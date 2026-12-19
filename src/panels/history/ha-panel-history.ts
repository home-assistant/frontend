import {
  mdiChartBoxOutline,
  mdiDotsVertical,
  mdiDownload,
  mdiImagePlus,
  mdiRestart,
  mdiTuneVariant,
} from "@mdi/js";
import { differenceInHours } from "date-fns";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type {
  HassServiceTarget,
  UnsubscribeFunc,
} from "home-assistant-js-websocket/dist/types";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import { ensureArray } from "../../common/array/ensure-array";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import { storage } from "../../common/decorators/storage";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomEvent,
  HASSDomTargetEvent,
} from "../../common/dom/fire_event";
import { computeDomain } from "../../common/entity/compute_domain";
import { navigate } from "../../common/navigate";
import { constructUrlCurrentPath } from "../../common/url/construct-url";
import {
  createHistoryLogbookUrl,
  decodeHistoryLogbookQueryParams,
  historyLogbookTargetFromQueryParams,
  historyLogbookTargetsEqual,
} from "../../common/url/history-logbook-query-params";
import {
  extractSearchParamsObject,
  removeSearchParam,
} from "../../common/url/search-params";
import { computeRTL } from "../../common/util/compute_rtl";
import { shallowEqual } from "../../common/util/shallow-equal";
import {
  DEFAULT_CHART_WIDTH,
  MIN_TIME_BETWEEN_UPDATES,
} from "../../components/chart/ha-chart-base";
import "../../components/chart/ha-chart-zoom-slider";
import "../../components/chart/state-history-charts";
import type { StateHistoryCharts } from "../../components/chart/state-history-charts";
import "../../components/date-picker/ha-date-range-nav";
import "../../components/ha-button";
import "../../components/ha-card";
import "../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import "../../components/ha-empty-state";
import "../../components/ha-filter-pane";
import type { HaFilterPane } from "../../components/ha-filter-pane";
import "../../components/ha-filter-entity-types";
import "../../components/ha-filter-integrations";
import "../../components/ha-filter-pane-chip";
import "../../components/ha-icon-button";
import type { SourceFilters } from "../../components/ha-sources-picker";
import {
  applySourceFilters,
  countSourceFilters,
  countTargets,
  setSourceFilter,
  sourceFiltersStyles,
} from "../../components/ha-sources-picker";
import "../../components/ha-spinner";
import "../../components/ha-top-app-bar-fixed";
import {
  apiContext,
  configContext,
  connectionContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
  statesContext,
  uiContext,
} from "../../data/context";
import type { EntitySources } from "../../data/entity/entity_sources";
import { fetchEntitySourcesWithCache } from "../../data/entity/entity_sources";
import { entityTypesNeedStates } from "../../data/entity/entity_type";
import type { HistoryResult, HistoryStates } from "../../data/history";
import {
  computeHistory,
  computeHistoryUpdateDelay,
  convertStatisticsToHistory,
  countHistoryStates,
  mergeHistoryResults,
  subscribeHistory,
} from "../../data/history";
import {
  fetchStatistics,
  getStatisticMetadata,
  isExternalStatistic,
  type StatisticsMetaData,
} from "../../data/recorder";
import { resolveEntityIDs } from "../../data/selector";
import { showAlertDialog } from "../../dialogs/generic/show-dialog-box";
import { haStyle, haStyleScrollbar } from "../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantConnection,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
  HomeAssistantUI,
} from "../../types";
import { csvDownload, csvSafeString } from "../../util/csv";
import { addEntitiesToLovelaceView } from "../lovelace/editor/add-entities-to-view";

const EMPTY_STATES: HassEntityStates = {};

@customElement("ha-panel-history")
class HaPanelHistory extends LitElement {
  @property({ reflect: true, type: Boolean }) public narrow = false;

  @property({ reflect: true, type: Boolean }) rtl = false;

  @state() private _startDate: Date;

  @state() private _endDate: Date;

  @state() private _targetPickerValue: HassServiceTarget = {};

  // Remembers the last user-picked selection as a fallback for visits without
  // URL params. Kept separate from _targetPickerValue because localStorage is
  // synced across tabs and would leak one tab's selection into the others.
  @storage({
    key: "historyPickedValue",
    state: false,
    subscribe: false,
  })
  private _storedTargetPickerValue?: HassServiceTarget;

  @state() private _isLoading = false;

  // The zoom window shared by all charts, in percent of their x-axis
  @state() private _zoomRange: [number, number] = [0, 100];

  @state() private _zoomBarHeld = false;

  @state() private _filters: SourceFilters = {};

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  private _allStates: HassEntityStates = {};

  // Only a device class narrows down using the states.
  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: HaPanelHistory, states) {
      this._allStates = states ?? {};
      return entityTypesNeedStates(this._filters?.types)
        ? this._allStates
        : EMPTY_STATES;
    },
    watch: ["_filters"],
  })
  private _filterStates: HassEntityStates = EMPTY_STATES;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @consume({ context: uiContext, subscribe: true })
  private _ui!: HomeAssistantUI;

  // Only one filter is expanded at a time, so that it can use the height
  // that is left in the pane.
  @state() private _expandedFilter?: string;

  @storage({
    key: "historySourceFilters",
    state: false,
    subscribe: false,
  })
  private _storedFilters?: SourceFilters;

  @state() private _showSources?: boolean;

  @query("ha-filter-pane") private _filterPane?: HaFilterPane;

  @state() private _entitySources?: EntitySources;

  @state() private _stateHistory?: HistoryResult;

  private _mungedStateHistory?: HistoryResult;

  @state() private _statisticsHistory?: HistoryResult;

  @state()
  private _showBack?: boolean;

  @query("state-history-charts")
  private _stateHistoryCharts?: StateHistoryCharts;

  private _subscribed?: Promise<UnsubscribeFunc | undefined>;

  private _fetchedEntityIds?: string[];

  private _statsFetchId = 0;

  private _interval?: number;

  private _historyUpdateTimer?: number;

  private _historyGeneration = 0;

  public constructor() {
    super();

    const start = new Date();
    start.setHours(start.getHours() - 1, 0, 0, 0);
    this._startDate = start;

    const end = new Date();
    end.setHours(end.getHours() + 2, 0, 0, 0);
    this._endDate = end;
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._getHistory();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeHistory();
  }

  protected render() {
    const entityIds = this._getEntityIds();
    const targetCount = countTargets(this._targetPickerValue);
    const filterCount = countSourceFilters(this._filters);
    const sourceCount = targetCount + filterCount;
    const hasTargets = targetCount > 0;
    // A target whose entities are all filtered out fetches nothing.
    const loading =
      this._isLoading || (entityIds.length > 0 && !this._mungedStateHistory);
    const hasResults =
      !!this._mungedStateHistory &&
      (this._mungedStateHistory.line.length > 0 ||
        this._mungedStateHistory.timeline.length > 0);
    const hasCharts = !loading && hasTargets && hasResults;
    const showZoomBar = hasCharts && (this._isZoomed() || this._zoomBarHeld);
    const sourcesLabel = sourceCount
      ? this._i18n.localize("ui.panel.history.sources_count", {
          count: entityIds.length,
        })
      : this._i18n.localize("ui.panel.history.sources");

    return html`
      <ha-top-app-bar-fixed
        .narrow=${this.narrow}
        .backButton=${!!this._showBack}
      >
        <h1 class="page-title" slot="title">
          ${this._i18n.localize("panel.history")}
        </h1>
        <ha-dropdown slot="actionItems" @wa-select=${this._handleMenuAction}>
          <ha-icon-button
            slot="trigger"
            .label=${this._i18n.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>

          <ha-dropdown-item value="download" .disabled=${this._isLoading}>
            ${this._i18n.localize("ui.panel.history.download_data")}
            <ha-svg-icon slot="icon" .path=${mdiDownload}></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item value="add-card" .disabled=${this._isLoading}>
            ${this._i18n.localize("ui.panel.history.add_card")}
            <ha-svg-icon slot="icon" .path=${mdiImagePlus}></ha-svg-icon>
          </ha-dropdown-item>
        </ha-dropdown>

        <div class="content">
          <div class="main">
            ${
              this._sourcesShown()
                ? html`<ha-filter-pane
                    .narrow=${this.narrow}
                    .label=${sourcesLabel}
                    .path=${mdiTuneVariant}
                    .count=${sourceCount}
                    .resultCount=${hasTargets ? entityIds.length : undefined}
                    .disabled=${this._isLoading}
                    @close-filter-pane=${this._closeSources}
                    @clear-filter=${this._clearSources}
                  >
                    <ha-sources-picker
                      .value=${this._targetPickerValue}
                      .filters=${this._filters}
                      .entitySources=${this._entitySources}
                      .disabled=${this._isLoading}
                      .description=${this._i18n.localize(
                        "ui.panel.history.no_targets"
                      )}
                      @value-changed=${this._targetsChanged}
                    ></ha-sources-picker>
                    <div
                      class=${classMap({
                        filters: true,
                        expanded: !!this._expandedFilter,
                      })}
                    >
                      <ha-filter-entity-types
                        .value=${this._filters.types}
                        .expanded=${
                          this._expandedFilter === "ha-filter-entity-types"
                        }
                        @data-table-filter-changed=${this._typesChanged}
                        @expanded-changed=${this._filterExpanded}
                      ></ha-filter-entity-types>
                      <ha-filter-integrations
                        .value=${this._filters.integrations}
                        .expanded=${
                          this._expandedFilter === "ha-filter-integrations"
                        }
                        @data-table-filter-changed=${this._integrationsChanged}
                        @expanded-changed=${this._filterExpanded}
                      ></ha-filter-integrations>
                    </div>
                  </ha-filter-pane>`
                : nothing
            }
            <div class="content-column">
              <div class="toolbar">
                ${
                  this._sourcesShown() && !this.narrow
                    ? nothing
                    : html`<ha-filter-pane-chip
                        .label=${sourcesLabel}
                        .path=${mdiTuneVariant}
                        .count=${filterCount}
                        .active=${sourceCount > 0}
                        .disabled=${this._isLoading}
                        @click=${this._toggleSources}
                      ></ha-filter-pane-chip>`
                }
                <ha-date-range-nav
                  .disabled=${this._isLoading}
                  .startDate=${this._startDate}
                  .endDate=${this._endDate}
                  extended-presets
                  time-picker
                  @value-changed=${this._dateRangeChanged}
                ></ha-date-range-nav>
              </div>
              <div
                class="results ha-scrollbar ${classMap({
                  "has-zoom-bar": showZoomBar,
                })}"
              >
                ${
                  loading
                    ? html`<div class="progress-wrapper">
                        <ha-spinner></ha-spinner>
                      </div>`
                    : !hasTargets || !hasResults
                      ? this._renderEmptyState(hasTargets)
                      : html`
                          <state-history-charts
                            .historyData=${this._mungedStateHistory}
                            .startTime=${this._startDate}
                            .endTime=${this._endDate}
                            .narrow=${this.narrow}
                            sync-charts
                            inside-labels
                            @history-charts-zoom=${this._chartsZoomChanged}
                          >
                          </state-history-charts>
                        `
                }
              </div>
              ${
                hasCharts
                  ? html`<ha-card
                      class=${classMap({
                        "zoom-bar": true,
                        "keyboard-only": !showZoomBar,
                      })}
                    >
                      <ha-icon-button
                        .disabled=${!this._isZoomed()}
                        .label=${this._i18n.localize(
                          "ui.components.history_charts.zoom_reset"
                        )}
                        .path=${mdiRestart}
                        @click=${this._resetZoom}
                      ></ha-icon-button>
                      <ha-chart-zoom-slider
                        .start=${this._zoomRange[0]}
                        .end=${this._zoomRange[1]}
                        @zoom-slider-changed=${this._zoomSliderChanged}
                        @zoom-slider-reset=${this._resetZoom}
                        @pointerdown=${this._holdZoomBar}
                        @focusin=${this._holdZoomBar}
                        @pointerup=${this._releaseZoomBar}
                        @pointercancel=${this._releaseZoomBar}
                        @focusout=${this._releaseZoomBar}
                      ></ha-chart-zoom-slider>
                    </ha-card>`
                  : nothing
              }
            </div>
          </div>
        </div>
      </ha-top-app-bar-fixed>
    `;
  }

  private _isZoomed() {
    const [start, end] = this._zoomRange;
    return start !== 0 || end !== 100;
  }

  private _chartsZoomChanged(
    ev: HASSDomEvent<HASSDomEvents["history-charts-zoom"]>
  ) {
    this._zoomRange = [ev.detail.start, ev.detail.end];
    this._zoomBarHeld = false;
  }

  private _zoomSliderChanged(
    ev: HASSDomEvent<HASSDomEvents["zoom-slider-changed"]>
  ) {
    const { start, end } = ev.detail;
    this._zoomRange = [start, end];
    this._stateHistoryCharts?.zoom(start, end);
  }

  private _holdZoomBar() {
    this._zoomBarHeld = true;
  }

  private _releaseZoomBar(ev: Event & HASSDomCurrentTargetEvent<HTMLElement>) {
    // A mouse press focuses the slider, so it is kept until it loses focus
    this._zoomBarHeld =
      ev.type !== "focusout" && ev.currentTarget.matches(":focus-within");
  }

  private _resetZoom() {
    this._zoomBarHeld = false;
    this._zoomRange = [0, 100];
    this._stateHistoryCharts?.zoom(0, 100);
  }

  private _renderEmptyState(hasTargets: boolean) {
    return html`
      <ha-empty-state
        .icon=${mdiChartBoxOutline}
        .heading=${this._i18n.localize(
          hasTargets
            ? "ui.panel.history.no_results_title"
            : "ui.panel.history.start_search_title"
        )}
        .description=${this._i18n.localize(
          hasTargets
            ? "ui.panel.history.no_results"
            : "ui.panel.history.start_search"
        )}
      >
        <ha-button appearance="plain" @click=${this._openSources}>
          ${this._i18n.localize("ui.panel.history.change_sources")}
        </ha-button>
      </ha-empty-state>
    `;
  }

  public willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);

    if (
      changedProps.has("_stateHistory") ||
      changedProps.has("_statisticsHistory") ||
      changedProps.has("_startDate") ||
      changedProps.has("_endDate") ||
      changedProps.has("_targetPickerValue")
    ) {
      if (this._statisticsHistory && this._stateHistory) {
        this._mungedStateHistory = mergeHistoryResults(
          this._stateHistory,
          this._statisticsHistory,
          this._allStates,
          this._registries.entities,
          this._registries.devices,
          this._formatters.formatEntityName,
          computeRTL(
            this._i18n.language,
            this._i18n.translationMetadata.translations
          )
        );
      } else {
        this._mungedStateHistory =
          this._stateHistory || this._statisticsHistory;
      }
    }

    if (this.hasUpdated) {
      return;
    }

    const queryParams = decodeHistoryLogbookQueryParams(
      extractSearchParamsObject()
    );
    const urlTarget = historyLogbookTargetFromQueryParams(queryParams);
    const initialValue = urlTarget ?? this._storedTargetPickerValue;
    if (initialValue) {
      this._targetPickerValue = initialValue;
    }
    // A target linked from another page must not be narrowed by stored filters.
    if (
      this._storedFilters &&
      (!urlTarget ||
        historyLogbookTargetsEqual(
          urlTarget,
          this._storedTargetPickerValue ?? {}
        ))
    ) {
      this._filters = this._storedFilters;
    }
    if (queryParams.start_date) {
      this._startDate = queryParams.start_date;
    }
    if (queryParams.end_date) {
      this._endDate = queryParams.end_date;
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    // The filters label themselves with keys from the config panel.
    this._i18n.loadFragmentTranslation("config");
    fetchEntitySourcesWithCache(this._api.callWS, this._allStates).then(
      (sources) => {
        this._entitySources = sources;
      }
    );
    const searchParams = extractSearchParamsObject();
    if (searchParams.back === "1" && history.length > 1) {
      this._showBack = true;
      navigate(constructUrlCurrentPath(removeSearchParam("back")), {
        replace: true,
      });
    }
  }

  protected updated(changedProps: PropertyValues) {
    // On narrow screens, the sources sheet covers the results, so only fetch
    // once it is closed instead of on every source change.
    if (this.narrow && this._sourcesShown()) {
      return;
    }
    if (
      changedProps.has("_startDate") ||
      changedProps.has("_endDate") ||
      !shallowEqual(this._getEntityIds(), this._fetchedEntityIds)
    ) {
      this._getHistory();
      this._getStats();
    }
  }

  private _sourcesShown(): boolean {
    return this._showSources ?? !this.narrow;
  }

  private _toggleSources() {
    this._showSources = !this._sourcesShown();
  }

  private _openSources() {
    if (this._sourcesShown()) {
      this._filterPane?.highlight();
      return;
    }
    this._showSources = true;
  }

  private _closeSources() {
    this._showSources = false;
  }

  private _typesChanged(
    ev: HASSDomEvent<HASSDomEvents["data-table-filter-changed"]>
  ) {
    this._setFilter("types", ev);
  }

  private _integrationsChanged(
    ev: HASSDomEvent<HASSDomEvents["data-table-filter-changed"]>
  ) {
    this._setFilter("integrations", ev);
  }

  private _setFilter(
    key: keyof SourceFilters,
    ev: HASSDomEvent<HASSDomEvents["data-table-filter-changed"]>
  ) {
    this._filters = setSourceFilter(this._filters, key, ev.detail.value);
    this._storedFilters = this._filters;
  }

  private _filterExpanded(
    ev: HASSDomEvent<HASSDomEvents["expanded-changed"]> &
      HASSDomTargetEvent<HTMLElement>
  ) {
    if (ev.detail.expanded) {
      this._expandedFilter = ev.target.localName;
    } else if (this._expandedFilter === ev.target.localName) {
      this._expandedFilter = undefined;
    }
  }

  private _clearSources() {
    this._filters = {};
    this._storedFilters = this._filters;
    this._targetPickerValue = {};
    this._storedTargetPickerValue = this._targetPickerValue;
    this._updatePath();
  }

  private async _getStats() {
    const statisticIds = this._getEntityIds();
    this._fetchedEntityIds = statisticIds;
    const fetchId = ++this._statsFetchId;

    // The previous statistics would otherwise show under the new selection
    // until the request is done, and with only external statistics nothing
    // else shows the loading.
    this._statisticsHistory = undefined;
    if (statisticIds.length === 0) {
      return;
    }

    const statsStartDate = new Date(this._startDate);
    // History uses the end datapoint of the statistic, so if we want the
    // graph to start at 7AM, need to fetch the statistic from 6AM.
    statsStartDate.setHours(statsStartDate.getHours() - 1);

    const externalIds = statisticIds.filter(isExternalStatistic);

    let statistics;
    let metadata: StatisticsMetaData[];
    try {
      [statistics, metadata] = await Promise.all([
        fetchStatistics(
          this._api.callWS,
          statsStartDate,
          this._endDate,
          statisticIds,
          "hour",
          undefined,
          ["mean", "state"]
        ),
        // External statistics take name and unit from the metadata. Without
        // it they are still shown, under their ID.
        externalIds.length
          ? getStatisticMetadata(this._api.callWS, externalIds).catch(() => [])
          : Promise.resolve([]),
      ]);
    } catch (_err) {
      // External statistics have no state history that would end the loading
      if (fetchId === this._statsFetchId) {
        this._statisticsHistory = { line: [], timeline: [] };
      }
      return;
    }

    if (fetchId !== this._statsFetchId) {
      return;
    }

    this._statisticsHistory = convertStatisticsToHistory(
      this._allStates,
      this._registries.entities,
      this._registries.devices,
      this._hassConfig.config,
      this._i18n.locale,
      this._i18n.localize,
      this._formatters.formatEntityName,
      computeRTL(
        this._i18n.language,
        this._i18n.translationMetadata.translations
      ),
      statistics,
      statisticIds,
      true,
      Object.fromEntries(metadata.map((meta) => [meta.statistic_id, meta]))
    );
  }

  private async _getHistory() {
    const sourceIds = this._getEntityIds();
    this._fetchedEntityIds = sourceIds;
    const entityIds = sourceIds.filter((id) => !isExternalStatistic(id));

    if (entityIds.length === 0) {
      // The running subscription would keep pushing the previous entities.
      this._unsubscribeHistory();
      this._stateHistory = undefined;
      this._isLoading = false;
      // Charts of external statistics stay mounted, so reset their zoom too
      this._resetZoom();
      return;
    }

    this._isLoading = true;
    // The charts are rebuilt once loaded, so they start unzoomed.
    this._zoomRange = [0, 100];
    this._zoomBarHeld = false;

    if (this._subscribed) {
      this._unsubscribeHistory();
    }

    const now = new Date();

    // The first message is applied right away, live updates to a large history are coalesced
    const generation = this._historyGeneration;
    let lastApplied = 0;
    let pending: HistoryStates | undefined;
    const applyHistory = (history: HistoryStates) => {
      lastApplied = Date.now();
      this._isLoading = false;
      this._stateHistory = computeHistory(
        this._allStates,
        this._registries.entities,
        this._registries.devices,
        this._hassConfig.config,
        this._i18n.locale,
        this._i18n.localize,
        this._formatters.formatEntityName,
        computeRTL(
          this._i18n.language,
          this._i18n.translationMetadata.translations
        ),
        history,
        entityIds,
        true
      );
    };

    this._subscribed = subscribeHistory(
      this._connection.connection,
      () => this._allStates,
      (history) => {
        // A replaced subscription can still deliver until its unsubscribe is acknowledged
        if (generation !== this._historyGeneration) {
          return;
        }
        const delay = lastApplied
          ? computeHistoryUpdateDelay(
              countHistoryStates(history),
              Math.min(this._endDate.getTime(), Date.now()) -
                this._startDate.getTime(),
              (this._stateHistoryCharts?.clientWidth || DEFAULT_CHART_WIDTH) *
                window.devicePixelRatio,
              MIN_TIME_BETWEEN_UPDATES
            )
          : 0;
        const wait = lastApplied + delay - Date.now();
        if (wait <= 0) {
          window.clearTimeout(this._historyUpdateTimer);
          this._historyUpdateTimer = undefined;
          pending = undefined;
          applyHistory(history);
          return;
        }
        // Every message carries the complete history, so the latest one wins.
        pending = history;
        this._stateHistoryCharts?.requestUpdate();
        if (this._historyUpdateTimer === undefined) {
          this._historyUpdateTimer = window.setTimeout(() => {
            this._historyUpdateTimer = undefined;
            if (pending) {
              const latest = pending;
              pending = undefined;
              applyHistory(latest);
            }
          }, wait);
        }
      },
      this._startDate,
      this._endDate,
      entityIds
    );
    this._subscribed.catch(() => {
      this._isLoading = false;
      this._stateHistory = { line: [], timeline: [] };
      this._unsubscribeHistory();
    });
    if (this._endDate > now) {
      this._setRedrawTimer();
    }
  }

  private _setRedrawTimer() {
    clearInterval(this._interval);
    const now = new Date();
    const end = this._endDate > now ? now : this._endDate;
    const timespan = differenceInHours(end, this._startDate);
    this._interval = window.setInterval(
      () => this._stateHistoryCharts?.requestUpdate(),
      // if timespan smaller than 1 hour, update every 10 seconds, smaller than 5 hours, redraw every minute, otherwise every 5 minutes
      timespan < 2
        ? 10000
        : timespan < 10
          ? 60 * 1000
          : MIN_TIME_BETWEEN_UPDATES
    );
  }

  private _unsubscribeHistory() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = undefined;
    }
    window.clearTimeout(this._historyUpdateTimer);
    this._historyUpdateTimer = undefined;
    this._historyGeneration++;
    if (this._subscribed) {
      this._subscribed.then((unsub) => unsub?.()).catch(() => undefined);
      this._subscribed = undefined;
    }
  }

  private _getEntityIds(): string[] {
    return this.__filterEntityIds(
      this.__resolveTargetEntityIds(
        this._targetPickerValue,
        this._registries.entities,
        this._registries.devices,
        this._registries.areas
      ),
      this._filters,
      this._filterStates,
      this._registries.entities,
      this._entitySources
    );
  }

  // Same rules as the target picker, so that the chip and the picker agree.
  private __resolveTargetEntityIds = memoizeOne(
    (
      targetPickerValue: HassServiceTarget,
      entities: HomeAssistantRegistries["entities"],
      devices: HomeAssistantRegistries["devices"],
      areas: HomeAssistantRegistries["areas"]
    ): string[] => {
      const picked = new Set(ensureArray(targetPickerValue.entity_id));
      return resolveEntityIDs(
        this._allStates,
        targetPickerValue,
        entities,
        devices,
        areas
      ).filter(
        (entityId) => picked.has(entityId) || !entities[entityId]?.hidden
      );
    }
  );

  private __filterEntityIds = memoizeOne(applySourceFilters);

  private _dateRangeChanged(ev) {
    this._startDate = ev.detail.value.startDate;
    this._endDate = ev.detail.value.endDate;
    this._updatePath();
  }

  private _targetsChanged(ev) {
    this._targetPickerValue = ev.detail.value || {};
    this._storedTargetPickerValue = this._targetPickerValue;
    this._updatePath();
  }

  private _updatePath() {
    navigate(
      createHistoryLogbookUrl(
        "/history",
        this._targetPickerValue,
        this._startDate,
        this._endDate
      ),
      { replace: true }
    );
  }

  private async _handleMenuAction(ev: HaDropdownSelectEvent) {
    const action = ev.detail.item.value;
    switch (action) {
      case "download":
        this._downloadHistory();
        break;
      case "add-card":
        this._suggestCard();
        break;
    }
  }

  private _downloadHistory() {
    // Make a copy because getEntityIDs is memoized and sort works in-place
    const entities = [...this._getEntityIds()].sort();
    if (entities.length === 0 || !this._mungedStateHistory) {
      showAlertDialog(this, {
        title: this._i18n.localize("ui.panel.history.download_data_error"),
        text: this._i18n.localize("ui.panel.history.error_no_data"),
        warning: true,
      });
      return;
    }

    const headers = ["entity_id", "state", "last_changed"];
    const csv: string[][] = [[]]; // headers will be replaced later.
    const processedDomainAttributes = new Set<string>();
    const domainAttributes: Record<string, Record<string, number>> = {
      climate: {
        current_temperature: 0,
        hvac_action: 0,
        target_temp_high: 0,
        target_temp_low: 0,
        temperature: 0,
      },
      humidifier: {
        action: 0,
        current_humidity: 0,
        humidity: 0,
      },
      water_heater: {
        current_temperature: 0,
        operation_mode: 0,
        temperature: 0,
      },
    };
    const formatDate = (number) => new Date(number).toISOString();
    // Entities without recorded states in the range get their current state
    // added, which can be after the selected end
    const end = this._endDate.getTime();

    for (const line of this._mungedStateHistory.line) {
      for (const entity of line.data) {
        const entityId = entity.entity_id;
        const domain = computeDomain(entityId);
        const extraAttributes = domainAttributes[domain];

        // Add extra attributes to headers if needed
        if (extraAttributes && !processedDomainAttributes.has(domain)) {
          processedDomainAttributes.add(domain);
          let index = headers.length;
          for (const attr of Object.keys(extraAttributes)) {
            headers.push(attr);
            extraAttributes[attr] = index;
            index += 1;
          }
        }

        if (entity.statistics) {
          for (const s of entity.statistics) {
            if (s.last_changed > end) {
              continue;
            }
            csv.push([entityId, s.state, formatDate(s.last_changed)]);
          }
        }

        for (const s of entity.states) {
          if (s.last_changed > end) {
            continue;
          }
          const lastChanged = formatDate(s.last_changed);
          const data = [entityId, s.state, lastChanged];

          if (s.attributes && extraAttributes) {
            const attrs = s.attributes;
            for (const [attr, index] of Object.entries(extraAttributes)) {
              if (attr in attrs) {
                data[index] = attrs[attr];
              }
            }
          }

          csv.push(data);
        }
      }
    }
    for (const timeline of this._mungedStateHistory.timeline) {
      const entityId = timeline.entity_id;
      for (const s of timeline.data) {
        if (s.last_changed > end) {
          continue;
        }
        csv.push([
          entityId,
          csvSafeString(s.state),
          formatDate(s.last_changed),
        ]);
      }
    }
    csv[0] = headers;
    csvDownload(csv, "history.csv");
  }

  private _suggestCard() {
    const entities = this._getEntityIds();
    if (entities.length === 0 || !this._mungedStateHistory) {
      showAlertDialog(this, {
        title: this._i18n.localize("ui.panel.history.add_card_error"),
        text: this._i18n.localize("ui.panel.history.error_no_data"),
        warning: true,
      });
      return;
    }

    // If you pick things like "This week", the end date can be in the future
    const endDateTime = Math.min(this._endDate.getTime(), Date.now());
    const cards = [
      {
        title: this._i18n.localize("panel.history"),
        type: "history-graph",
        hours_to_show: Math.round(
          (endDateTime - this._startDate.getTime()) / 1000 / 60 / 60
        ),
        entities,
      },
    ];
    addEntitiesToLovelaceView(
      this,
      this._api.callWS,
      this._connection.connection,
      this._i18n.localize,
      this._i18n.loadFragmentTranslation,
      this._ui.panels,
      {
        cardConfig: cards,
        sectionConfig: {
          title: this._i18n.localize("panel.history"),
          cards,
        },
        entities,
      }
    );
  }

  static get styles() {
    return [
      haStyle,
      sourceFiltersStyles,
      haStyleScrollbar,
      css`
        :host {
          /* The target picker chips need more room than a plain filter list. */
          --ha-filter-pane-width: 340px;
        }

        ha-top-app-bar-fixed {
          height: 100vh;
          overflow-x: hidden;
          overflow-y: visible;
        }

        .page-title {
          font-size: inherit;
          margin: inherit;
          line-height: inherit;
        }

        :host {
          --ha-generic-picker-width: min(400px, calc(100vw - 32px));
          --ha-generic-picker-max-width: 400px;
        }

        .content {
          display: flex;
          flex-direction: column;
          height: calc(
            100vh - var(--header-height, 0px) - var(
                --safe-area-inset-top,
                0px
              ) - var(--safe-area-inset-bottom, 0px)
          );
          box-sizing: border-box;
          overflow: hidden;
        }

        .main {
          display: flex;
          flex: 1;
          min-height: 0;
        }

        .content-column {
          position: relative;
          display: flex;
          flex-direction: column;
          flex: 1;
          min-width: 0;
          --zoom-bar-bottom: var(--ha-space-10);
        }
        :host([narrow]) .content-column {
          --zoom-bar-bottom: var(--ha-space-2);
        }

        .toolbar {
          display: flex;
          align-items: center;
          gap: var(--ha-space-4);
          box-sizing: border-box;
          height: 56px;
          flex-shrink: 0;
          padding: 0 16px;
          border-bottom: 1px solid var(--divider-color);
          direction: var(--direction);
          overflow-x: auto;
          scrollbar-width: none;
        }

        .toolbar::-webkit-scrollbar {
          display: none;
        }

        .toolbar > * {
          flex-shrink: 0;
        }

        .results {
          flex: 1;
          min-width: 0;
          overflow: hidden auto;
          padding: var(--ha-space-4);
        }

        /* Room to scroll the last chart out from under the zoom bar */
        .results.has-zoom-bar {
          padding-bottom: calc(
            56px + var(--zoom-bar-bottom) + var(--ha-space-4)
          );
        }

        /* Kept in the tab order, as zooming from the keyboard starts here */
        .zoom-bar.keyboard-only {
          clip-path: inset(50%);
        }

        /* Floats like the energy dashboard's date bar */
        .zoom-bar {
          position: absolute;
          inset-inline: var(--ha-space-4);
          bottom: var(--zoom-bar-bottom);
          z-index: 1;
          max-width: 600px;
          height: 56px;
          margin-inline: auto;
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          padding: 0 var(--ha-space-4);
          --ha-card-box-shadow: var(--ha-box-shadow-l);
        }
        :host([narrow]) .zoom-bar {
          inset-inline: var(--ha-space-2);
        }
        .zoom-bar ha-chart-zoom-slider {
          flex: 1;
          min-width: 0;
        }

        /* Narrow screens: keep the vertical rhythm but give the charts the
           horizontal space back. */
        :host([narrow]) .results {
          padding-inline: var(--ha-space-2);
        }

        .progress-wrapper {
          position: relative;
          display: flex;
          align-items: center;
          flex-direction: column;
          padding: 16px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-history": HaPanelHistory;
  }
}
