import "@home-assistant/webawesome/dist/components/divider/divider";
import { ResizeController } from "@lit-labs/observers/resize-controller";
import { mdiCalendarSync, mdiChevronDown, mdiPlus, mdiRefresh } from "@mdi/js";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { arrayWith, arrayWithout } from "../../common/array/array-with";
import { QueryParamsController } from "../../common/controllers/query-params-controller";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { storage } from "../../common/decorators/storage";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import { calendarQueryParamConfig } from "../../common/url/calendar-query-params";
import { decodeQueryParams } from "../../common/url/query-params";
import "../../components/ha-button";
import "../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import type { HaDropdownItem } from "../../components/ha-dropdown-item";
import "../../components/ha-icon-button";
import "../../components/ha-spinner";
import "../../components/ha-state-icon";
import "../../components/ha-svg-icon";
import "../../components/ha-two-pane-top-app-bar-fixed";
import "../../components/item/ha-list-item-option";
import type { HaListItemOption } from "../../components/item/ha-list-item-option";
import "../../components/list/ha-list-selectable";
import type { HaListSelectable } from "../../components/list/ha-list-selectable";
import type { AlternateDateFormat } from "../../data/alternate-calendar";
import {
  alternateCalendarName,
  supportedAlternateCalendars,
} from "../../data/alternate-calendar";
import type { AlternateCalendarSettings } from "../../data/alternate-calendar-settings";
import {
  saveAlternateCalendarSettings,
  subscribeAlternateCalendarSettings,
  toggleAlternateCalendar,
} from "../../data/alternate-calendar-settings";
import type { Calendar } from "../../data/calendar";
import {
  calendarEventFromQueryParams,
  getCalendars,
} from "../../data/calendar";
import { CalendarEventsController } from "../../data/calendar-events-controller";
import { ConnectionSubscriptionController } from "../../data/connection-subscription-controller";
import {
  apiContext,
  configContext,
  connectionContext,
  formattersContext,
  fullEntitiesContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import type { EntityRegistryEntry } from "../../data/entity/entity_registry";
import { fetchIntegrationManifest } from "../../data/integration";
import { showConfigFlowDialog } from "../../dialogs/config-flow/show-dialog-config-flow";
import { panelIsReady } from "../../layouts/panel-ready";
import { haStyle } from "../../resources/styles";
import type {
  CalendarViewChanged,
  HomeAssistantApi,
  HomeAssistantConnection,
  HomeAssistantFormatters,
} from "../../types";
import "./ha-full-calendar";
import { showCalendarEventEditDialog } from "./show-dialog-calendar-event-editor";

@customElement("ha-panel-calendar")
class PanelCalendar extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ type: Boolean, reflect: true }) public mobile = false;

  @state() private _calendars: Calendar[] = [];

  @state()
  @consume({ context: fullEntitiesContext, subscribe: true })
  private _entityRegistry?: EntityRegistryEntry[];

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({
    context: internationalizationContext,
    subscribe: true,
    transform: (value) => value?.language,
  })
  private _language!: string;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => !!value?.user?.is_admin,
  })
  private _isAdmin!: boolean;

  @consume({ context: statesContext, subscribe: true })
  private _states?: HassEntityStates;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: HomeAssistantFormatters;

  @consume({ context: connectionContext, subscribe: true })
  private _connection?: HomeAssistantConnection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state()
  @storage({
    key: "deSelectedCalendars",
    state: true,
  })
  private _deSelectedCalendars: string[] = [];

  // Saved in the user's data, so it follows them to every device
  @state() private _alternateSettings: AlternateCalendarSettings = {
    calendars: [],
    format: "numeric",
  };

  private _start?: Date;

  private _end?: Date;

  private _events = new CalendarEventsController(this);

  private _queryParams = new QueryParamsController(
    this,
    calendarQueryParamConfig,
    {
      enabled: () => true,
      navigated: () => this._openEventDialogFromUrl(),
      path: "/calendar",
    }
  );

  private _showPaneController = new ResizeController(this, {
    callback: (entries) => entries[0]?.contentRect.width > 750,
  });

  private _mql?: MediaQueryList;

  private _initialReady = false;

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeAlternateCalendarSettings(connection, (settings) => {
          this._alternateSettings = settings;
        }).catch(() => () => undefined),
    });
  }

  public connectedCallback() {
    super.connectedCallback();
    this._mql = window.matchMedia(
      "(max-width: 450px), all and (max-height: 500px)"
    );
    this._mql.addEventListener("change", this._setIsMobile);
    this.mobile = this._mql.matches;
    if (this.hasUpdated) {
      this._subscribeCalendarEvents(this._selectedCalendars);
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._mql?.removeEventListener("change", this._setIsMobile!);
    this._mql = undefined;
  }

  private _setIsMobile = (ev: MediaQueryListEvent) => {
    this.mobile = ev.matches;
  };

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    // Refresh calendars when entity registry updates (includes color changes)
    if (changedProps.has("_entityRegistry")) {
      this._calendars = this._computeCalendars();
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._openEventDialogFromUrl();
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (!changedProps.has("_entityRegistry") || !this._entityRegistry) {
      return;
    }
    if (!this._initialReady) {
      this._initialReady = true;
      panelIsReady(this);
    }
    // Resubscribe events if view dates are available (handles both initial load and color updates)
    if (this._start && this._end) {
      this._events.unsubscribeAll().then(() => {
        this._subscribeCalendarEvents(this._selectedCalendars);
      });
    }
  }

  private _computeCalendars(): Calendar[] {
    if (!this._entityRegistry || !this._states || !this._formatters) {
      return [];
    }
    return getCalendars(
      this._states,
      this._formatters.formatEntityName,
      this,
      this._entityRegistry
    );
  }

  protected render(): TemplateResult {
    if (!this._entityRegistry) {
      return html`
        <ha-two-pane-top-app-bar-fixed .narrow=${this.narrow}>
          <div slot="title">
            ${this._localize("ui.components.calendar.my_calendars")}
          </div>
          <div class="loading">
            <ha-spinner></ha-spinner>
          </div>
        </ha-two-pane-top-app-bar-fixed>
      `;
    }

    const calendarItems = this._calendars.map(
      (selCal) => html`
        <ha-dropdown-item
          type="checkbox"
          @click=${this._requestSelected}
          .value=${selCal.entity_id}
          .checked=${!this._deSelectedCalendars.includes(selCal.entity_id)}
        >
          <ha-state-icon
            slot="icon"
            .stateObj=${selCal}
            style="--icon-primary-color: ${selCal.backgroundColor}"
          ></ha-state-icon>
          ${selCal.name}
        </ha-dropdown-item>
      `
    );
    const showPane = this._showPaneController.value ?? !this.narrow;
    return html`
      <ha-two-pane-top-app-bar-fixed
        .pane=${showPane}
        footer
        .narrow=${this.narrow}
      >
        ${
          !showPane
            ? html`<ha-dropdown slot="title">
                <ha-button slot="trigger">
                  ${this._localize("ui.components.calendar.my_calendars")}
                  <ha-svg-icon slot="end" .path=${mdiChevronDown}></ha-svg-icon>
                </ha-button>
                ${calendarItems}
                ${
                  this._isAdmin
                    ? html`<wa-divider></wa-divider>
                        <ha-dropdown-item @click=${this._addCalendar}>
                          <ha-svg-icon
                            .path=${mdiPlus}
                            slot="icon"
                          ></ha-svg-icon>
                          ${this._localize(
                            "ui.components.calendar.create_calendar"
                          )}
                        </ha-dropdown-item>`
                    : nothing
                }
              </ha-dropdown>`
            : html`<div slot="title">
                ${this._localize("ui.components.calendar.my_calendars")}
              </div>`
        }
        <ha-icon-button
          slot="actionItems"
          .path=${mdiRefresh}
          .label=${this._localize("ui.common.refresh")}
          @click=${this._handleRefresh}
        ></ha-icon-button>
        ${this._renderAlternateCalendarMenu()}
        ${
          showPane
            ? html`<ha-list-selectable
                  slot="pane"
                  multi
                  aria-label=${this._localize(
                    "ui.components.calendar.my_calendars"
                  )}
                  @ha-list-item-selected=${this._handleCalendarToggled}
                  @ha-list-item-deselected=${this._handleCalendarToggled}
                >
                  ${this._calendars.map(
                    (selCal) => html`
                      <ha-list-item-option
                        appearance="checkbox"
                        selection-position="end"
                        .value=${selCal.entity_id}
                        .selected=${!this._deSelectedCalendars.includes(
                          selCal.entity_id
                        )}
                      >
                        <ha-state-icon
                          slot="start"
                          .stateObj=${selCal}
                          style="--icon-primary-color: ${selCal.backgroundColor}"
                        ></ha-state-icon>
                        <span slot="headline">${selCal.name}</span>
                      </ha-list-item-option>
                    `
                  )}
                </ha-list-selectable>
                ${
                  this._isAdmin
                    ? html`<ha-button
                        slot="pane-footer"
                        appearance="filled"
                        @click=${this._addCalendar}
                      >
                        <ha-svg-icon
                          slot="start"
                          .path=${mdiPlus}
                        ></ha-svg-icon>
                        ${this._localize(
                          "ui.components.calendar.create_calendar"
                        )}
                      </ha-button>`
                    : nothing
                }`
            : nothing
        }
        <ha-full-calendar
          add-fab
          .events=${this._events.events}
          .calendars=${this._calendars}
          .narrow=${this.narrow}
          .initialView=${this.narrow ? "listWeek" : "dayGridMonth"}
          .error=${this._computeError(this._events.errorCalendars)}
          .alternateCalendars=${this._alternateSettings.calendars}
          .alternateDateFormat=${this._alternateSettings.format}
          @view-changed=${this._handleViewChanged}
        ></ha-full-calendar>
      </ha-two-pane-top-app-bar-fixed>
    `;
  }

  private _renderAlternateCalendarMenu() {
    const calendars = supportedAlternateCalendars();
    if (!calendars.length) {
      return nothing;
    }
    const { calendars: enabled, format } = this._alternateSettings;
    return html`<ha-dropdown
      slot="actionItems"
      @wa-select=${this._alternateCalendarMenuSelected}
    >
      <ha-icon-button
        slot="trigger"
        .path=${mdiCalendarSync}
        .label=${this._localize("ui.components.calendar.alternate_dates")}
      ></ha-icon-button>
      ${calendars.map(
        (calendarId) =>
          html`<ha-dropdown-item
            type="checkbox"
            .value=${calendarId}
            .checked=${enabled.includes(calendarId)}
          >
            ${alternateCalendarName(calendarId, this._language)}
          </ha-dropdown-item>`
      )}
      <wa-divider></wa-divider>
      ${(["numeric", "named"] as const).map(
        (value) =>
          html`<ha-dropdown-item .value=${value} .selected=${format === value}>
            ${this._localize(`ui.components.calendar.alternate_format_${value}`)}
          </ha-dropdown-item>`
      )}
    </ha-dropdown>`;
  }

  // wa-select covers mouse and keyboard; click handlers miss Enter and Space
  private _alternateCalendarMenuSelected(ev: HaDropdownSelectEvent): void {
    const { item } = ev.detail;
    if (item.type !== "checkbox") {
      this._saveAlternateSettings({
        ...this._alternateSettings,
        format: item.value as AlternateDateFormat,
      });
      return;
    }
    // Keep the menu open to toggle several calendars
    ev.preventDefault();
    this._saveAlternateSettings(
      toggleAlternateCalendar(this._alternateSettings, item.value)
    );
  }

  private _saveAlternateSettings(settings: AlternateCalendarSettings): void {
    // Shown at once; the subscription confirms it, also on other devices
    this._alternateSettings = settings;
    const connection = this._connection?.connection;
    if (connection) {
      saveAlternateCalendarSettings(connection, settings).catch(
        () => undefined
      );
    }
  }

  private get _selectedCalendars(): Calendar[] {
    return this._calendars
      .filter((selCal) => !this._deSelectedCalendars.includes(selCal.entity_id))
      .map((cal) => cal);
  }

  private _subscribeCalendarEvents(calendars: Calendar[]): void {
    if (
      !this._start ||
      !this._end ||
      !this._connection ||
      calendars.length === 0
    ) {
      return;
    }

    this._events.subscribe(
      this._connection.connection,
      calendars,
      this._start,
      this._end
    );
  }

  private _requestSelected(ev: Event) {
    ev.stopPropagation();
    const item = ev.currentTarget as HaDropdownItem;
    this._setCalendarSelected(item.value as string, !item.checked);
  }

  private _handleCalendarToggled(ev: CustomEvent<number>) {
    const option = (ev.currentTarget as HaListSelectable).items[ev.detail] as
      HaListItemOption | undefined;
    if (!option?.value) {
      return;
    }
    this._setCalendarSelected(
      option.value,
      ev.type === "ha-list-item-selected"
    );
  }

  private _setCalendarSelected(entityId: string, selected: boolean) {
    if (selected) {
      this._deSelectedCalendars = arrayWithout(
        this._deSelectedCalendars,
        entityId
      );
      const calendar = this._calendars.find(
        (cal) => cal.entity_id === entityId
      );
      if (!calendar) {
        return;
      }
      this._subscribeCalendarEvents([calendar]);
    } else {
      this._deSelectedCalendars = arrayWith(
        this._deSelectedCalendars,
        entityId
      );
      this._events.unsubscribe(entityId);
    }
  }

  private _addCalendar = async (): Promise<void> => {
    showConfigFlowDialog(this, {
      startFlowHandler: "local_calendar",
      manifest: await fetchIntegrationManifest(this._api, "local_calendar"),
      dialogClosedCallback: ({ flowFinished }) => {
        if (flowFinished) {
          this._calendars = this._computeCalendars();
        }
      },
    });
  };

  private _openEventDialogFromUrl() {
    const searchParams = this._queryParams.searchParams();
    if (!searchParams) {
      return;
    }
    const params = decodeQueryParams(searchParams, calendarQueryParamConfig);
    if (!params.add_event) {
      return;
    }

    this._queryParams.write({});
    showCalendarEventEditDialog(this, {
      calendarId: params.entity_id,
      newEvent: calendarEventFromQueryParams(params),
      updated: () => this._handleRefresh(),
    });
  }

  private async _handleViewChanged(
    ev: HASSDomEvent<CalendarViewChanged>
  ): Promise<void> {
    this._start = ev.detail.start;
    this._end = ev.detail.end;
    await this._events.unsubscribeAll();
    this._subscribeCalendarEvents(this._selectedCalendars);
  }

  private async _handleRefresh(): Promise<void> {
    await this._events.unsubscribeAll();
    this._subscribeCalendarEvents(this._selectedCalendars);
  }

  private _computeError(error_entity_ids: string[]): string | undefined {
    if (error_entity_ids.length === 0) {
      return undefined;
    }
    const nameList = error_entity_ids
      .map(
        (error_entity_id) =>
          this._calendars.find((cal) => cal.entity_id === error_entity_id)
            ?.name ?? error_entity_id
      )
      .join(", ");

    return `${this._localize(
      "ui.components.calendar.event_retrieval_error"
    )} ${nameList}`;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
        }
        ha-full-calendar {
          --calendar-header-padding: 12px;
          --calendar-border-radius: var(--ha-border-radius-square);
          --calendar-border-width: 1px 0;
          height: calc(
            100vh - var(--header-height, 0px) - var(
                --safe-area-inset-top,
                0px
              ) - var(--safe-area-inset-bottom, 0px)
          );
        }
        ha-dropdown ha-button {
          --ha-font-size-m: var(--ha-font-size-l);
        }
        ha-button[slot="pane-footer"] {
          display: block;
          width: fit-content;
          margin: var(--ha-space-2) auto var(--ha-space-2);
        }

        ha-dropdown-item[type="checkbox"] {
          padding-left: 32px;
          padding-inline-start: 32px;
          padding-inline-end: initial;
          --icon-primary-color: var(--ha-color-fill-neutral-loud-resting);
        }

        /* The dropdown indents every item when some are checkboxes, but the
           create item sits below a divider */
        ha-dropdown-item:not([type="checkbox"]) {
          padding-inline-start: 1em;
        }

        ha-dropdown-item[aria-checked="true"] {
          --icon-primary-color: var(--primary-color);
        }

        :host([mobile]) {
          padding-left: unset;
          padding-inline-start: unset;
          padding-inline-end: initial;
        }
        .loading {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: var(--ha-space-8);
          min-height: 400px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-calendar": PanelCalendar;
  }
}
