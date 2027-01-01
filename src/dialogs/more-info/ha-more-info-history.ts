import type { ContextType } from "@lit/context";
import { startOfYesterday, subHours } from "date-fns";
import {
  ERR_CONNECTION_LOST,
  isConnectionLost,
} from "home-assistant-js-websocket";
import type { HassConfig } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { computeDomain } from "../../common/entity/compute_domain";
import { createSearchParam } from "../../common/url/search-params";
import { computeRTL } from "../../common/util/compute_rtl";
import "../../components/chart/state-history-charts";
import "../../components/chart/statistics-chart";
import "../../components/ha-alert";
import {
  apiContext,
  configContext,
  connectionContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
  statesContext,
} from "../../data/context";
import type { HistoryResult } from "../../data/history";
import {
  computeHistory,
  subscribeHistoryStatesTimeWindow,
} from "../../data/history";
import type {
  Statistics,
  StatisticsMetaData,
  StatisticsTypes,
} from "../../data/recorder";
import { fetchStatistics, getStatisticMetadata } from "../../data/recorder";
import { haStyle } from "../../resources/styles";

declare global {
  interface HASSDomEvents {
    closed: undefined;
  }
}

interface HistoryError {
  code: string | number;
  message: string;
}

const statTypes: StatisticsTypes = ["state", "min", "mean", "max"];

@customElement("ha-more-info-history")
export class MoreInfoHistory extends LitElement {
  @property({ attribute: false }) public entityId!: string;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config,
  })
  private _hassConfig?: HassConfig;

  @consume({ context: statesContext, subscribe: true })
  private _states?: ContextType<typeof statesContext>;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities?: ContextType<typeof entitiesContext>;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: ContextType<typeof formattersContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection?: ContextType<typeof connectionContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api?: ContextType<typeof apiContext>;

  @state() private _stateHistory?: HistoryResult;

  @state() private _statistics?: Statistics;

  private _showMoreHref = "";

  private _statNames?: Record<string, string>;

  private _interval?: number;

  // An old request can finish after a disconnect or a switch back to the same entity.
  private _historyGeneration = 0;

  private _subscribed?: Promise<(() => Promise<void>) | undefined>;

  @state() private _error?: HistoryError;

  private _metadata?: Record<string, StatisticsMetaData>;

  protected render() {
    if (!this.entityId) {
      return nothing;
    }

    return html`${
      this._hassConfig && isComponentLoaded(this._hassConfig, "history")
        ? html`<div class="header">
              <div>
                <h2>
                  ${this._i18n.localize("ui.dialogs.more_info_control.history")}
                </h2>
                ${
                  this._statistics
                    ? html`<div class="header-secondary">
                        ${this._i18n.localize(
                          "ui.dialogs.more_info_control.aggregate"
                        )}
                      </div>`
                    : nothing
                }
              </div>
              ${
                __DEMO__
                  ? nothing
                  : html`<a href=${this._showMoreHref}
                      >${this._i18n.localize(
                        "ui.dialogs.more_info_control.show_more"
                      )}</a
                    >`
              }
            </div>
            ${
              this._error
                ? html`<ha-alert alert-type="error">
                    ${this._i18n.localize("ui.components.history_charts.error")}:
                    ${this._error.message || this._error.code}
                  </ha-alert>`
                : this._statistics
                  ? html`<statistics-chart
                      .isLoadingData=${!this._statistics}
                      .statisticsData=${this._statistics}
                      .metadata=${this._metadata}
                      .statTypes=${statTypes}
                      .names=${this._statNames}
                      hide-legend
                      .clickForMoreInfo=${false}
                    ></statistics-chart>`
                  : html`<state-history-charts
                      up-to-now
                      .historyData=${this._stateHistory}
                      .isLoadingData=${!this._stateHistory}
                      .showNames=${false}
                      .clickForMoreInfo=${false}
                    ></state-history-charts>`
            }`
        : ""
    }`;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);

    if (changedProps.has("entityId")) {
      this._stateHistory = undefined;
      this._statistics = undefined;

      if (!this.entityId) {
        this._unsubscribeHistory();
        return;
      }

      const params = {
        entity_id: this.entityId,
        start_date: startOfYesterday().toISOString(),
        back: "1",
      };

      this._showMoreHref = `/history?${createSearchParam(params)}`;

      this._getStateHistory();
    } else if (
      changedProps.has("_hassConfig") &&
      this.entityId &&
      !this._subscribed &&
      (!this._error || this._error.code === ERR_CONNECTION_LOST)
    ) {
      // Retry when components become available after backend restart
      const oldConfig = changedProps.get("_hassConfig") as
        HassConfig | undefined;
      if (oldConfig?.components !== this._hassConfig?.components) {
        this._getStateHistory();
      }
    }
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated && this.entityId) {
      this._getStateHistory();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeHistory();
  }

  private _unsubscribeHistory() {
    this._historyGeneration++;
    clearInterval(this._interval);
    if (this._subscribed) {
      this._subscribed.then((unsub) => unsub?.()).catch(() => undefined);
      this._subscribed = undefined;
    }
  }

  private _redrawGraph() {
    if (this._stateHistory) {
      this._stateHistory = { ...this._stateHistory };
    }
  }

  private _setUpdateTimer() {
    clearInterval(this._interval);
    this._interval = window.setInterval(() => {
      // If using statistics, refresh the data
      if (this._statistics) {
        // Keep the last chart on a failed refresh and retry on the next tick.
        this._fetchStatistics().catch(() => undefined);
      }
      // If using history, redraw the graph to update the time axis
      if (this._stateHistory) {
        this._redrawGraph();
      }
    }, 1000 * 60);
  }

  private async _getStatisticsMetaData(statisticIds: string[] | undefined) {
    const statsMetadataArray = await getStatisticMetadata(
      this._api!.callWS,
      statisticIds
    );
    const statisticsMetaData = {};
    statsMetadataArray.forEach((x) => {
      statisticsMetaData[x.statistic_id] = x;
    });
    return statisticsMetaData;
  }

  private async _fetchStatistics(): Promise<boolean> {
    const generation = this._historyGeneration;
    // Fire off the metadata and fetch at the same time
    // to avoid waiting in sequence so the UI responds
    // faster.
    const _metadata = this._getStatisticsMetaData([this.entityId]);
    const _statistics = fetchStatistics(
      this._api!.callWS,
      subHours(new Date(), 24),
      undefined,
      [this.entityId],
      "5minute",
      undefined,
      statTypes
    );
    const [metadata, statistics] = await Promise.all([_metadata, _statistics]);
    if (generation !== this._historyGeneration) {
      return false;
    }
    if (metadata && Object.keys(metadata).length) {
      this._metadata = metadata;
      this._statistics = statistics;
      this._statNames = { [this.entityId]: "" };
      return true;
    }
    return false;
  }

  private _setHistoryError(
    err: HistoryError | { error: HistoryError } | typeof ERR_CONNECTION_LOST
  ) {
    const error =
      err === ERR_CONNECTION_LOST
        ? undefined
        : typeof err === "object" && err && "error" in err
          ? err.error
          : err;
    this._error = isConnectionLost(err)
      ? {
          code: ERR_CONNECTION_LOST,
          message:
            error?.message ??
            this._i18n.localize("ui.notification_toast.connection_lost"),
        }
      : error;
  }

  private async _getStateHistory(): Promise<void> {
    this._unsubscribeHistory();
    if (!this.isConnected || !this._hassConfig) {
      return;
    }
    this._error = undefined;
    const generation = this._historyGeneration;
    if (
      isComponentLoaded(this._hassConfig, "recorder") &&
      computeDomain(this.entityId) === "sensor"
    ) {
      const stateObj = this._states?.[this.entityId];
      // If there is no state class, the integration providing the entity
      // has not opted into statistics so there is no need to check as it
      // requires another round-trip to the server.
      if (stateObj && stateObj.attributes.state_class) {
        const hasStatistics = await this._fetchStatistics().catch((err) => {
          if (generation === this._historyGeneration && !this._statistics) {
            this._setHistoryError(err);
          }
          return !!this._statistics;
        });
        if (generation !== this._historyGeneration || this._error) {
          return;
        }
        if (hasStatistics) {
          // Using statistics, set up refresh timer
          this._setUpdateTimer();
          return;
        }
      }
    }

    if (!isComponentLoaded(this._hassConfig, "history")) {
      return;
    }
    this._statistics = undefined;

    this._subscribed = subscribeHistoryStatesTimeWindow(
      this._connection!.connection,
      () => this._states ?? {},
      (combinedHistory) => {
        if (generation !== this._historyGeneration || !this._subscribed) {
          // Message came in before we had a chance to unload
          return;
        }
        const i18n = this._i18n;
        this._stateHistory = computeHistory(
          this._states ?? {},
          this._entities ?? {},
          this._hassConfig!,
          i18n.locale,
          i18n.localize,
          this._formatters!.formatEntityName,
          computeRTL(i18n.language, i18n.translationMetadata.translations),
          combinedHistory,
          [this.entityId]
        );
      },
      24,
      [this.entityId]
    ).catch((err) => {
      if (generation === this._historyGeneration) {
        this._subscribed = undefined;
        clearInterval(this._interval);
        this._setHistoryError(err);
      }
      return undefined;
    });
    this._setUpdateTimer();
  }

  static styles = [
    haStyle,
    css`
      .header {
        display: flex;
        flex-direction: row;
        justify-content: space-between;
        align-items: center;
        margin-bottom: var(--ha-space-2);
        padding-inline: var(--ha-space-6);
      }
      .header > a,
      a:visited {
        color: var(--primary-color);
      }
      .header-secondary {
        font-size: var(--ha-font-size-s);
        color: var(--secondary-text-color);
      }
      h2 {
        margin: 0;
      }
      ha-alert,
      state-history-charts,
      statistics-chart {
        display: block;
        padding-inline: var(--ha-space-6);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-more-info-history": MoreInfoHistory;
  }
}
