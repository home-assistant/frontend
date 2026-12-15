import type { Connection } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { classMap } from "lit/directives/class-map";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { applyThemesOnElement } from "../../../common/dom/apply_themes_on_element";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { debounce } from "../../../common/util/debounce";
import "../../../components/ha-card";
import { SkeletonLoadingController } from "../../../components/skeleton/skeleton-loading-controller";
import type { Calendar } from "../../../data/calendar";
import { getCalendarColors } from "../../../data/calendar";
import { CalendarEventsController } from "../../../data/calendar-events-controller";
import { ConnectionSubscriptionController } from "../../../data/connection-subscription-controller";
import { connectionContext, uiContext } from "../../../data/context";
import type { ExtEntityRegistryEntry } from "../../../data/entity/entity_registry";
import { subscribeEntityRegistryEntries } from "../../../data/entity/entity_registry";
import type { Themes } from "../../../data/ws-themes";
import type {
  CalendarViewChanged,
  FullCalendarView,
  HomeAssistant,
  HomeAssistantConnection,
  HomeAssistantUI,
} from "../../../types";
import "../../calendar/ha-full-calendar";
import type { HAFullCalendar } from "../../calendar/ha-full-calendar";
import { findEntities } from "../common/find-entities";
import "../components/hui-warning";
import type {
  LovelaceCard,
  LovelaceCardEditor,
  LovelaceGridOptions,
} from "../types";
import type { CalendarCardConfig } from "./types";

@customElement("hui-calendar-card")
export class HuiCalendarCard extends LitElement implements LovelaceCard {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-calendar-card-editor");
    return document.createElement("hui-calendar-card-editor");
  }

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[],
    entitiesFill: string[]
  ) {
    const includeDomains = ["calendar"];
    const maxEntities = 2;
    const foundEntities = findEntities(
      hass,
      maxEntities,
      entities,
      entitiesFill,
      includeDomains
    );

    return {
      entities: foundEntities,
    };
  }

  @property({ attribute: false }) public layout?: string;

  @state() private _config?: CalendarCardConfig;

  @state() private _calendars: Calendar[] = [];

  @state() private _narrow = false;

  @state() private _registryEntries?: Record<
    string,
    ExtEntityRegistryEntry | null
  >;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, Themes>({
    transformer: (ui) => ui?.themes,
  })
  private _themes?: Themes;

  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @state() private _eventsLoaded = false;

  @query("ha-full-calendar") private _fullCalendar?: HAFullCalendar;

  private _startDate?: Date;

  private _endDate?: Date;

  private _resizeObserver?: ResizeObserver;

  private _events = new CalendarEventsController(this);

  protected readonly _skeletonLoading = new SkeletonLoadingController(
    this,
    () => !this._registryEntries || !this._eventsLoaded
  );

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      enabled: () => Boolean(this._config),
      key: () => this._config?.entities.join(),
      subscribe: (connection) =>
        subscribeEntityRegistryEntries(
          connection,
          { entity_ids: this._config!.entities },
          (entries) => {
            this._registryEntries = entries;
          }
        ),
    });
  }

  public setConfig(config: CalendarCardConfig): void {
    if (!config.entities?.length) {
      throw new Error("Entities must be specified");
    }

    if (!Array.isArray(config.entities)) {
      throw new Error("Entities need to be an array");
    }

    if (this._config?.entities !== config.entities) {
      this._events.unsubscribeAll();
      // Subscription will happen when view-changed event fires
    }

    this._config = { initial_view: "dayGridMonth", ...config };
  }

  public willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);

    // Don't build calendars until the registry entries are loaded
    if (!this._registryEntries) {
      return;
    }

    // Reset loading state when config changes or registry entries update
    if (changedProps.has("_config") || changedProps.has("_registryEntries")) {
      this._eventsLoaded = false;
    }

    if (
      !this.hasUpdated ||
      (changedProps.has("_config") && this._config?.entities) ||
      changedProps.has("_registryEntries")
    ) {
      const computedStyles = getComputedStyle(this);
      if (this._config?.entities) {
        this._calendars = this._config.entities.map((entity, idx) => ({
          entity_id: entity,
          ...getCalendarColors(
            this._registryEntries?.[entity]?.options?.calendar?.color,
            idx,
            computedStyles
          ),
        }));
      }
    }
  }

  public getCardSize(): number {
    return 12;
  }

  public getGridOptions(): LovelaceGridOptions {
    return {
      rows: 6,
      columns: 12,
      min_columns: 4,
      min_rows: 4,
    };
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this.updateComplete.then(() => this._attachObserver());
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
    }
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const rows = this._config.grid_options
      ? this._config.grid_options.rows
      : this._config.layout_options?.grid_rows;
    const autoHeight = this.layout === "grid" && rows === "auto";

    const views: FullCalendarView[] = [
      "dayGridMonth",
      "dayGridDay",
      "listWeek",
    ];

    return html`
      <ha-card>
        ${
          this._config.title
            ? html`<div class="header">${this._config.title}</div>`
            : nothing
        }
        <ha-full-calendar
          class=${classMap({
            "is-grid": this.layout === "grid" && !autoHeight,
            "is-panel": this.layout === "panel",
            "has-title": !!this._config.title,
          })}
          ?auto-height=${autoHeight}
          ?add-fab=${this._config.show_add_event}
          add-fab-style=${this._config.show_add_event ? (this._config.add_event_style ?? "below") : nothing}
          add-fab-size=${this._config.show_add_event && this._config.add_event_style !== "header" ? (this._config.add_event_size ?? "small") : nothing}
          .narrow=${this._narrow}
          .events=${this._events.events}
          .calendars=${this._calendars}
          .views=${views}
          .initialView=${this._config.initial_view!}
          .error=${
            this._events.errorCalendars.length
              ? this._localize("ui.components.calendar.event_retrieval_error")
              : undefined
          }
          @view-changed=${this._handleViewChanged}
        ></ha-full-calendar>
      </ha-card>
    `;
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);

    if (!this._config) {
      return;
    }

    // The calendar draws its month and title by itself after this update,
    // so the skeleton is read again once it has
    this._fullCalendar?.updateComplete.then(() =>
      this._skeletonLoading.refresh()
    );

    // Resubscribe when registry entries change (to update colors)
    if (changedProps.has("_registryEntries") && this._registryEntries) {
      this._events.unsubscribeAll().then(() => {
        this._subscribeCalendarEvents();
      });
    }

    // If no calendars configured, mark events as loaded to hide spinner
    if (
      this._registryEntries &&
      !this._calendars.length &&
      !this._eventsLoaded
    ) {
      this._eventsLoaded = true;
    }

    // Reveal the calendar once it has rendered the first events of every calendar
    if (this._calendars.length && !this._eventsLoaded && this._events.loaded) {
      requestAnimationFrame(() => {
        this._eventsLoaded = true;
      });
    }

    if (!this._themes) {
      return;
    }

    const oldConfig = changedProps.get("_config") as
      CalendarCardConfig | undefined;

    if (
      changedProps.has("_themes") ||
      (changedProps.has("_config") && oldConfig?.theme !== this._config.theme)
    ) {
      applyThemesOnElement(this, this._themes, this._config.theme);
    }
  }

  private async _handleViewChanged(
    ev: HASSDomEvent<CalendarViewChanged>
  ): Promise<void> {
    this._startDate = ev.detail.start;
    this._endDate = ev.detail.end;
    this._eventsLoaded = false;
    // The calendar has drawn a new view, and draws its title next
    this._fullCalendar?.updateComplete.then(() =>
      this._skeletonLoading.refresh()
    );
    await this._events.unsubscribeAll();
    this._subscribeCalendarEvents();
  }

  private _subscribeCalendarEvents(): void {
    if (!this._connection || !this._startDate || !this._endDate) {
      return;
    }

    this._events.subscribe(
      this._connection,
      this._calendars,
      this._startDate,
      this._endDate
    );
  }

  private _measureCard() {
    this._narrow = this.offsetWidth < 870;
  }

  private async _attachObserver(): Promise<void> {
    if (!this._resizeObserver) {
      this._resizeObserver = new ResizeObserver(
        debounce(() => this._measureCard(), 250, false)
      );
    }
    this._resizeObserver.observe(this);
  }

  static styles = css`
    ha-card {
      position: relative;
      padding: 0 8px 8px;
      box-sizing: border-box;
      height: 100%;
      overflow: hidden;
    }

    .header {
      color: var(--ha-card-header-color, var(--primary-text-color));
      font-size: var(--ha-card-header-font-size, var(--ha-font-size-2xl));
      line-height: var(--ha-line-height-condensed);
      padding-top: 16px;
      padding-left: 8px;
      padding-inline-start: 8px;
      direction: var(--direction);
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    ha-full-calendar {
      --calendar-height: 400px;
      display: flex;
      width: 100%;
      height: 100%;
      min-height: var(--calendar-height);
    }

    ha-full-calendar[auto-height] {
      --calendar-height: auto;
      height: auto;
    }

    ha-full-calendar.is-grid,
    ha-full-calendar.is-panel {
      --calendar-height: calc(100% - 16px);
    }

    ha-full-calendar.is-grid.has-title,
    ha-full-calendar.is-panel.has-title {
      --header-height: calc(
        var(--ha-card-header-font-size, var(--ha-font-size-2xl)) *
          var(--ha-line-height-condensed) + 16px
      );
      --calendar-height: calc(
        100% - var(--ha-card-header-font-size, var(--ha-font-size-2xl)) - 22px
      );
      height: calc(100% - var(--header-height));
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-calendar-card": HuiCalendarCard;
  }
}
