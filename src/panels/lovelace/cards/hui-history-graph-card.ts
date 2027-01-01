import type { ContextType } from "@lit/context";
import { subHours } from "date-fns";
import type {
  Connection,
  HassConfig,
  HassEntityState,
  HassEntityStates,
} from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import { theme2hex } from "../../../common/color/convert-color";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityStates } from "../../../common/decorators/consume-context-entry";
import { createSearchParam } from "../../../common/url/search-params";
import { computeRTL } from "../../../common/util/compute_rtl";
import { deepEqual } from "../../../common/util/deep-equal";
import {
  DEFAULT_CHART_WIDTH,
  MIN_TIME_BETWEEN_UPDATES,
} from "../../../components/chart/ha-chart-base";
import "../../../components/chart/state-history-charts";
import "../../../components/ha-alert";
import "../../../components/ha-card";
import "../../../components/ha-icon-next";
import "../../../components/ha-tooltip";
import {
  apiContext,
  configContext,
  connectionContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
} from "../../../data/context";
import {
  computeHistory,
  computeHistoryUpdateDelay,
  convertStatisticsToHistory,
  countHistoryStates,
  createHistoryUpdateCoalescer,
  mergeHistoryResults,
  subscribeHistoryStatesTimeWindow,
  type HistoryResult,
  type HistoryStates,
  type HistoryUpdateCoalescer,
} from "../../../data/history";
import { fetchStatistics, type Statistics } from "../../../data/recorder";
import type {
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
} from "../../../types";
import { processConfigEntities } from "../common/process-config-entities";
import type { LovelaceCard, LovelaceGridOptions } from "../types";
import type { GraphEntityConfig, HistoryGraphCardConfig } from "./types";

export const DEFAULT_HOURS_TO_SHOW = 24;

@customElement("hui-history-graph-card")
export class HuiHistoryGraphCard extends LitElement implements LovelaceCard {
  public static async getConfigElement() {
    await import("../editor/config-elements/hui-history-graph-card-editor");
    return document.createElement("hui-history-graph-card-editor");
  }

  public static getStubConfig(): HistoryGraphCardConfig {
    // Hard coded to sun.sun to prevent high server load when it would pick an entity with a lot of state changes
    return { type: "history-graph", entities: ["sun.sun"] };
  }

  @state() private _history?: HistoryResult;

  @state() private _config?: HistoryGraphCardConfig;

  @state() private _error?: { code: string; message: string };

  @state() private _entityIds: string[] = [];

  @state()
  @consumeEntityStates({ entityIdPath: ["_entityIds"] })
  private _stateObjs?: HassEntityStates | null;

  @consume({ context: entitiesContext, subscribe: true })
  private _entityRegistry?: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: HomeAssistantFormatters;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: HomeAssistantInternationalization;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _hassConfig?: HassConfig;

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api?: ContextType<typeof apiContext>;

  private _colors: Record<string, string | undefined> = {};

  private _entities: GraphEntityConfig[] = [];

  private _historyLinkId = `history-${Math.random().toString(36).substring(2, 9)}`;

  private _hoursToShow = DEFAULT_HOURS_TO_SHOW;

  private _interval?: number;

  private _subscribed?: Promise<(() => Promise<void>) | undefined>;

  private _historyUpdates?: HistoryUpdateCoalescer;

  private _combinedHistory?: HistoryStates;

  private _statistics?: Statistics;

  private _stateHistory?: HistoryResult;

  private _statisticsHistory?: HistoryResult;

  public getCardSize(): number {
    return (this._config?.title ? 2 : 0) + 2 * (this._entityIds?.length || 1);
  }

  getGridOptions(): LovelaceGridOptions {
    return {
      columns: 12,
      min_columns: 6,
      min_rows: 2,
    };
  }

  public setConfig(config: HistoryGraphCardConfig): void {
    if (!config.entities || !Array.isArray(config.entities)) {
      throw new Error("Entities need to be an array");
    }

    if (!config.entities.length) {
      throw new Error("You must include at least one entity");
    }

    this._entities = config.entities
      ? processConfigEntities(config.entities)
      : [];
    this._entityIds = this._entities.map((entity) => entity.entity);

    this._hoursToShow = config.hours_to_show || DEFAULT_HOURS_TO_SHOW;

    this._config = config;
    this._computeColors();
  }

  private _names: Record<string, string> = {};

  private _computeNames = memoizeOne(
    (
      entities: GraphEntityConfig[],
      stateObjs: HassEntityStates | undefined,
      formatters: HomeAssistantFormatters | undefined
    ): Record<string, string> => {
      const names: Record<string, string> = {};
      if (!formatters) {
        return names;
      }
      entities.forEach((entity) => {
        // Leave unset so timeline/line charts use computeHistory's Device ▸ Entity
        // labels. Only YAML `name` overrides that default.
        if (entity.name === undefined) {
          return;
        }
        const stateObj =
          stateObjs?.[entity.entity] ??
          ({
            entity_id: entity.entity,
            state: "unavailable",
            attributes: {},
          } as HassEntityState);
        names[entity.entity] = formatters.formatEntityName(
          stateObj,
          entity.name
        );
      });
      // A new object makes the charts rebuild their data
      if (!deepEqual(names, this._names)) {
        this._names = names;
      }
      return this._names;
    }
  );

  private _computeColors() {
    if (!this._config) {
      return;
    }
    this._colors = {};
    this._entities.forEach((entity) => {
      // if color = undefined, it is automatically defined inside a chart component
      this._colors[entity.entity] = entity.color
        ? theme2hex(entity.color)
        : undefined;
    });
  }

  public willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("_formatters")) {
      this._computeStateHistory();
      this._computeStatisticsHistory();
      this._mergeHistory();
    }
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._subscribeHistory();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeHistory();
  }

  private async _subscribeHistory() {
    if (
      !this._connection ||
      !this._hassConfig ||
      !isComponentLoaded(this._hassConfig, "history") ||
      this._subscribed
    ) {
      return;
    }

    // The first message is applied right away, live updates to a large history are coalesced
    const historyUpdates = createHistoryUpdateCoalescer(
      (combinedHistory) => {
        this._combinedHistory = combinedHistory;
        this._computeStateHistory();
        this._mergeHistory();
      },
      (combinedHistory) =>
        computeHistoryUpdateDelay(
          countHistoryStates(combinedHistory),
          this._hoursToShow * 60 * 60 * 1000,
          (this.clientWidth || DEFAULT_CHART_WIDTH) * window.devicePixelRatio,
          MIN_TIME_BETWEEN_UPDATES
        )
    );
    this._historyUpdates = historyUpdates;

    this._subscribed = subscribeHistoryStatesTimeWindow(
      this._connection,
      () => this._stateObjs ?? {},
      // Messages that come in after unloading or resubscribing reach a cancelled coalescer
      (combinedHistory) => historyUpdates.update(combinedHistory),
      this._hoursToShow,
      this._entityIds
    ).catch((err) => {
      this._subscribed = undefined;
      this._error = err;
      return undefined;
    });

    await this._fetchStatistics();

    this._setRedrawTimer();
  }

  private get _rtl() {
    return computeRTL(
      this._i18n!.language,
      this._i18n!.translationMetadata.translations
    );
  }

  private _computeStateHistory() {
    if (
      !this._combinedHistory ||
      !this._entityRegistry ||
      !this._hassConfig ||
      !this._i18n ||
      !this._formatters
    ) {
      return;
    }
    this._stateHistory = computeHistory(
      this._stateObjs ?? {},
      this._entityRegistry,
      this._hassConfig,
      this._i18n.locale,
      this._i18n.localize,
      this._formatters.formatEntityName,
      this._rtl,
      this._combinedHistory,
      this._entityIds,
      this._config?.split_device_classes
    );
  }

  private _computeStatisticsHistory() {
    if (
      !this._statistics ||
      !this._entityRegistry ||
      !this._hassConfig ||
      !this._i18n ||
      !this._formatters
    ) {
      return;
    }
    this._statisticsHistory = convertStatisticsToHistory(
      this._stateObjs ?? {},
      this._entityRegistry,
      this._hassConfig,
      this._i18n.locale,
      this._i18n.localize,
      this._formatters.formatEntityName,
      this._rtl,
      this._statistics,
      this._entityIds,
      this._config?.split_device_classes
    );
  }

  private _mergeHistory() {
    if (this._stateHistory) {
      this._history = mergeHistoryResults(
        this._stateHistory,
        this._statisticsHistory,
        this._config?.split_device_classes
      );
    }
  }

  private async _fetchStatistics() {
    if (this._hoursToShow < 1 || !this._api) {
      // Statistics are hourly aggregates, not useful for sub-hour windows
      return;
    }
    const now = new Date();
    const start = subHours(now, this._hoursToShow + 1);

    this._statistics = await fetchStatistics(
      this._api.callWS,
      start,
      now,
      this._entityIds,
      "hour",
      undefined,
      ["mean", "state"]
    );

    this._computeStatisticsHistory();
    this._mergeHistory();
  }

  private _redrawGraph() {
    if (this._history) {
      this._history = { ...this._history };
    }
  }

  private _setRedrawTimer() {
    // redraw the graph every minute to update the time axis
    clearInterval(this._interval);
    if (this.isConnected) {
      this._interval = window.setInterval(() => this._redrawGraph(), 1000 * 60);
    }
  }

  private _unsubscribeHistory() {
    clearInterval(this._interval);
    this._historyUpdates?.cancel();
    this._historyUpdates = undefined;
    if (this._subscribed) {
      this._subscribed.then((unsub) => unsub?.()).catch(() => undefined);
      this._subscribed = undefined;
    }
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (!this._config || !this._hoursToShow || !this._entityIds.length) {
      return;
    }

    const oldConfig = changedProps.get("_config") as
      HistoryGraphCardConfig | undefined;

    if (
      changedProps.has("_connection") ||
      (changedProps.has("_config") &&
        (oldConfig?.entities !== this._config.entities ||
          oldConfig?.hours_to_show !== this._config.hours_to_show))
    ) {
      this._unsubscribeHistory();
      this._error = undefined;
      this._subscribeHistory();
    } else if (
      this.isConnected &&
      !this._subscribed &&
      !this._error &&
      changedProps.has("_hassConfig")
    ) {
      // Retry subscription when components become available after backend restart
      this._subscribeHistory();
    }
  }

  protected render() {
    if (!this._config || !this._i18n) {
      return nothing;
    }
    const start = subHours(new Date(), this._hoursToShow);
    const configUrl = `/history?${createSearchParam({
      entity_id: this._entityIds.join(","),
      back: "1",
      start_date: start.toISOString(),
    })}`;

    const columns = this._config.grid_options?.columns ?? 12;
    const narrow = typeof columns === "number" && columns <= 12;
    const hasFixedHeight = typeof this._config.grid_options?.rows === "number";
    const showNames = this._config.show_names !== false;

    return html`
      <ha-card>
        ${
          this._config.title
            ? html`
                <h1 class="card-header">
                  ${this._config.title}
                  <a
                    id=${this._historyLinkId}
                    href=${configUrl}
                    aria-label=${this._i18n.localize("panel.history")}
                  >
                    <ha-icon-next></ha-icon-next>
                  </a>
                  <ha-tooltip for=${this._historyLinkId} placement="left">
                    ${this._i18n.localize("panel.history")}
                  </ha-tooltip>
                </h1>
              `
            : nothing
        }
        <div
          class="content ${classMap({
            "has-header": !!this._config.title,
            "has-rows": !!this._config.grid_options?.rows,
            "has-height": hasFixedHeight,
          })}"
        >
          ${
            this._error
              ? html`
                  <ha-alert alert-type="error">
                    ${this._i18n.localize("ui.components.history_charts.error")}:
                    ${this._error.message || this._error.code}
                  </ha-alert>
                `
              : html`
                  <state-history-charts
                    .isLoadingData=${!this._history}
                    .historyData=${this._history}
                    .loadingEntityIds=${this._entityIds}
                    ?split-device-classes=${this._config.split_device_classes}
                    .names=${this._computeNames(
                      this._entities,
                      this._stateObjs ?? undefined,
                      this._formatters
                    )}
                    up-to-now
                    .hoursToShow=${this._hoursToShow}
                    .showNames=${showNames}
                    ?inside-labels=${this._config.label_position === "below"}
                    .logarithmicScale=${this._config.logarithmic_scale || false}
                    .minYAxis=${this._config.min_y_axis}
                    .maxYAxis=${this._config.max_y_axis}
                    .fitYData=${this._config.fit_y_data || false}
                    .colors=${this._colors}
                    .height=${hasFixedHeight ? "100%" : undefined}
                    .narrow=${narrow}
                    .expandLegend=${this._config.expand_legend}
                  ></state-history-charts>
                `
          }
        </div>
      </ha-card>
    `;
  }

  static styles = css`
    ha-card {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .card-header {
      justify-content: space-between;
      display: flex;
      padding-bottom: 0;
    }
    .card-header ha-icon-next {
      --ha-icon-button-size: 24px;
      line-height: 24px;
      color: var(--primary-text-color);
    }
    .content {
      padding: 0 16px 8px;
      flex: 1;
      overflow: hidden;
    }
    .content:has(state-history-charts) {
      overflow: visible;
    }
    .content.has-height:has(state-history-charts) {
      overflow: hidden;
    }
    .has-header {
      padding-top: 0;
    }
    state-history-charts {
      --timeline-top-margin: 16px;
    }
    .has-height state-history-charts {
      height: 100%;
    }
    .has-rows {
      --chart-max-height: 100%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-history-graph-card": HuiHistoryGraphCard;
  }
}
