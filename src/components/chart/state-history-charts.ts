import type { RenderItemFunction } from "@lit-labs/virtualizer/virtualize";
import type { HassConfig, HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import {
  customElement,
  eventOptions,
  property,
  queryAll,
  state,
} from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { restoreScroll } from "../../common/decorators/restore-scroll";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import type {
  HASSDomEvent,
  HASSDomTargetEvent,
} from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import { configContext, statesContext } from "../../data/context";
import type {
  HistoryResult,
  LineChartUnit,
  TimelineEntity,
} from "../../data/history";
import { expectedHistoryCharts } from "../../data/history";
import { loadVirtualizer } from "../../resources/virtualizer";
import type { HomeAssistantConfig } from "../../types";
import { SkeletonLoadingController } from "../skeleton/skeleton-loading-controller";
import { chartPlaceholderStyles } from "./chart-placeholder";
import "./state-history-chart-line";
import type { StateHistoryChartLine } from "./state-history-chart-line";
import "./state-history-chart-timeline";
import {
  timelineHeight,
  type StateHistoryChartTimeline,
} from "./state-history-chart-timeline";

const CANVAS_TIMELINE_ROWS_CHUNK = 10; // Split up the canvases to avoid hitting the render limit

const chunkData = (inputArray: any[], chunks: number) =>
  inputArray.reduce((results, item, idx) => {
    const chunkIdx = Math.floor(idx / chunks);
    if (!results[chunkIdx]) {
      results[chunkIdx] = [];
    }
    results[chunkIdx].push(item);
    return results;
  }, []);

declare global {
  interface HASSDomEvents {
    "y-width-changed": { value: number; chartIndex: number };
    "chart-zoom-with-index": {
      start: number;
      end: number;
      chartIndex: number;
    };
    "history-charts-zoom": { start: number; end: number };
  }
}

@customElement("state-history-charts")
export class StateHistoryCharts extends LitElement {
  @property({ attribute: false }) public historyData?: HistoryResult;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public names?: Record<string, string>;

  @property({ attribute: false }) public colors?: Record<
    string,
    string | undefined
  >;

  @property({ type: Boolean, reflect: true }) public virtualize = false;

  @property({ attribute: false }) public endTime?: Date;

  @property({ attribute: false }) public startTime?: Date;

  @property({ type: Boolean, attribute: "up-to-now" }) public upToNow = false;

  @property({ attribute: false }) public hoursToShow?: number;

  @property({ attribute: "show-names", type: Boolean }) public showNames = true;

  // Render timeline row names inside the plot (under each bar) instead of in a
  // left-hand column. Opt-in; used by the history panel and history-graph card.
  @property({ attribute: "inside-labels", type: Boolean })
  public insideLabels = false;

  @property({ attribute: "click-for-more-info", type: Boolean })
  public clickForMoreInfo = true;

  @property({ attribute: "is-loading-data", type: Boolean })
  public isLoadingData = false;

  /** The entities being loaded, so their charts' space can be held */
  @property({ attribute: false }) public loadingEntityIds?: string[];

  /** Whether those entities' charts are split by device class */
  @property({ attribute: "split-device-classes", type: Boolean })
  public splitDeviceClasses = false;

  protected readonly _skeletonLoading = new SkeletonLoadingController(
    this,
    () =>
      isComponentLoaded(this._hassConfig, "history") &&
      this.isLoadingData &&
      !this.historyData
  );

  @property({ attribute: "logarithmic-scale", type: Boolean })
  public logarithmicScale = false;

  @property({ attribute: false }) public minYAxis?: number;

  @property({ attribute: false }) public maxYAxis?: number;

  @property({ attribute: "fit-y-data", type: Boolean }) public fitYData = false;

  @property({ type: String }) public height?: string;

  @property({ attribute: "expand-legend", type: Boolean })
  public expandLegend?: boolean;

  @property({ attribute: "sync-charts", type: Boolean })
  public syncCharts = false;

  private _computedStartTime!: Date;

  private _computedEndTime!: Date;

  @state() private _maxYWidth = 0;

  @state() private _childYWidths: number[] = [];

  @state() private _chartCount = 0;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  private _currentStates?: HassEntityStates;

  /* The states only shape the placeholders shown while loading, so a change
     rerenders then, rather than on every state change once charts are drawn */
  @consume({ context: statesContext, subscribe: true })
  private set _states(states: HassEntityStates | undefined) {
    this._currentStates = states;

    if (this.isLoadingData && !this.historyData) {
      this.requestUpdate();
    }
  }

  private get _states(): HassEntityStates | undefined {
    return this._currentStates;
  }

  @queryAll("state-history-chart-line, state-history-chart-timeline")
  private _chartComponents!: NodeListOf<
    StateHistoryChartLine | StateHistoryChartTimeline
  >;

  private _isSyncing = false;

  // @ts-ignore
  @restoreScroll(".container") private _savedScrollPos?: number;

  protected render() {
    if (!isComponentLoaded(this._hassConfig, "history")) {
      return html`<div class="info">
        ${this._localize("ui.components.history_charts.history_disabled")}
      </div>`;
    }

    if (this.isLoadingData && !this.historyData) {
      return this._renderLoading();
    }

    if (this._isHistoryEmpty()) {
      return html`<div class="info">
        ${this._localize("ui.components.history_charts.no_history_found")}
      </div>`;
    }
    const combinedItems = this.historyData!.timeline.length
      ? (this.virtualize
          ? chunkData(this.historyData!.timeline, CANVAS_TIMELINE_ROWS_CHUNK)
          : [this.historyData!.timeline]
        ).concat(this.historyData!.line)
      : this.historyData!.line;

    // eslint-disable-next-line lit/no-this-assign-in-render
    this._chartCount = combinedItems.length;

    return html`
      ${
        this.virtualize
          ? html`<div
              class="container ha-scrollbar"
              @scroll=${this._saveScrollPos}
            >
              <lit-virtualizer
                scroller
                class="ha-scrollbar"
                .items=${combinedItems}
                .renderItem=${this._renderHistoryItem}
              >
              </lit-virtualizer>
            </div>`
          : html`${combinedItems.map((item, index) =>
              this._renderHistoryItem(item, index)
            )}`
      }
    `;
  }

  /* Takes the space the charts will, so nothing moves when they arrive */
  private _renderLoading() {
    const label = this._localize(
      "ui.components.history_charts.loading_history"
    );

    const expected =
      this.loadingEntityIds && this._states && !this.height && !this.virtualize
        ? expectedHistoryCharts(
            this.loadingEntityIds,
            this._states,
            this._hassConfig.unit_system.temperature,
            this.splitDeviceClasses
          )
        : undefined;

    if (!expected || (!expected.lines && !expected.timelineRows)) {
      // A chart given a height holds its space already, and its skeleton
      // fills it
      return html`<div
        class="info"
        data-skeleton="block"
        style=${styleMap({
          height: this.virtualize ? undefined : this.height,
        })}
      >
        ${label}
      </div>`;
    }

    // Only the first chart says what's happening, for where no skeleton is
    // drawn
    const timeline = expected.timelineRows
      ? html`<div class="entry-container timeline">
          <div
            class="info"
            data-skeleton="block"
            style=${styleMap({
              height: `${timelineHeight(
                expected.timelineRows,
                this.insideLabels && this.showNames
              )}px`,
            })}
          >
            ${label}
          </div>
        </div>`
      : nothing;

    const lines = Array.from(
      { length: expected.lines },
      (_, index) =>
        html`<div class="entry-container line placeholder-container">
          <div class="info placeholder" data-skeleton="block">
            ${index === 0 && !expected.timelineRows ? label : nothing}
          </div>
          ${
            // The loaded chart only has a legend when it shows names
            this.showNames
              ? html`<div
                  class="legend-placeholder"
                  data-skeleton="text"
                ></div>`
              : nothing
          }
        </div>`
    );

    return html`${timeline}${lines}`;
  }

  private _renderHistoryItem: RenderItemFunction<
    TimelineEntity[] | LineChartUnit
  > = (item, index) => {
    if (!item || index === undefined) {
      // eslint-disable-next-line lit/prefer-nothing
      return html``;
    }
    if (!Array.isArray(item)) {
      return html`<div class="entry-container line">
        <state-history-chart-line
          .unit=${item.unit}
          .data=${item.data}
          .identifier=${item.identifier}
          .showNames=${this.showNames}
          .startTime=${this._computedStartTime}
          .endTime=${this._computedEndTime}
          .paddingYAxis=${this._maxYWidth}
          .names=${this.names}
          .colors=${this.colors}
          .chartIndex=${index}
          .clickForMoreInfo=${this.clickForMoreInfo}
          .logarithmicScale=${this.logarithmicScale}
          .minYAxis=${this.minYAxis}
          .maxYAxis=${this.maxYAxis}
          .fitYData=${this.fitYData}
          @y-width-changed=${this._yWidthChanged}
          @chart-zoom-with-index=${this._handleTimelineSync}
          .height=${this.virtualize ? undefined : this.height}
          .expandLegend=${this.expandLegend}
          .zoomSlider=${this.syncCharts ? "never" : "auto"}
        ></state-history-chart-line>
      </div> `;
    }
    return html`<div class="entry-container timeline">
      <state-history-chart-timeline
        .data=${item}
        .startTime=${this._computedStartTime}
        .endTime=${this._computedEndTime}
        .showNames=${this.showNames}
        .insideLabels=${this.insideLabels}
        .names=${this.names}
        .narrow=${this.narrow}
        .chunked=${this.virtualize}
        .paddingYAxis=${this._maxYWidth}
        .chartIndex=${index}
        .clickForMoreInfo=${this.clickForMoreInfo}
        @y-width-changed=${this._yWidthChanged}
        @chart-zoom-with-index=${this._handleTimelineSync}
        .zoomSlider=${this.syncCharts ? "never" : "auto"}
      ></state-history-chart-timeline>
    </div> `;
  };

  protected shouldUpdate(changedProps: PropertyValues): boolean {
    if (
      changedProps.size === 1 &&
      changedProps.has("_maxYWidth") &&
      changedProps.get("_maxYWidth") === this._maxYWidth
    ) {
      return false;
    }
    return true;
  }

  protected willUpdate(changedProps: PropertyValues) {
    if (!this.hasUpdated) {
      loadVirtualizer();
    }
    if (
      [...changedProps.keys()].some(
        (prop) =>
          !(
            ["_maxYWidth", "_childYWidths", "_chartCount"] as PropertyKey[]
          ).includes(prop)
      )
    ) {
      // Don't recompute times when we just want to update layout
      // A browser clock behind the server's would put the newest states past
      // the end time, and the charts drop those. Rounded up because Date
      // truncates their sub-millisecond timestamps.
      const now = new Date(
        Math.max(Date.now(), Math.ceil(this._newestStateTime()))
      );

      this._computedEndTime =
        this.upToNow || !this.endTime || this.endTime > now
          ? now
          : this.endTime;

      if (this.startTime) {
        this._computedStartTime = this.startTime;
      } else if (this.hoursToShow) {
        this._computedStartTime = new Date(
          now.getTime() - 60 * 60 * this.hoursToShow * 1000
        );
      } else {
        let minTimeAll = (this.historyData?.timeline ?? []).reduce(
          (minTime, stateInfo) =>
            Math.min(
              minTime,
              new Date(stateInfo.data[0].last_changed).getTime()
            ),
          new Date().getTime()
        );

        minTimeAll = (this.historyData?.line ?? []).reduce(
          (minTimeLine, line) =>
            Math.min(
              minTimeLine,
              line.data.reduce(
                (minTimeData, data) =>
                  Math.min(
                    minTimeData,
                    new Date(data.states[0].last_changed).getTime()
                  ),
                minTimeLine
              )
            ),
          minTimeAll
        );

        this._computedStartTime = new Date(minTimeAll);
      }
    }
  }

  protected updated(changedProps: PropertyValues) {
    if (changedProps.has("_chartCount")) {
      if (this._chartCount < this._childYWidths.length) {
        this._childYWidths.length = this._chartCount;
        this._maxYWidth = Math.max(...Object.values(this._childYWidths), 0);
      }
    }
  }

  private _yWidthChanged(e: HASSDomEvent<HASSDomEvents["y-width-changed"]>) {
    this._childYWidths[e.detail.chartIndex] = e.detail.value;
    this._maxYWidth = Math.max(...Object.values(this._childYWidths), 0);
  }

  private _handleTimelineSync(
    e: HASSDomEvent<HASSDomEvents["chart-zoom-with-index"]>
  ) {
    if (!this.syncCharts || this._isSyncing) {
      return;
    }

    const { start, end, chartIndex } = e.detail;

    fireEvent(this, "history-charts-zoom", { start, end });
    this._syncZoomToAllCharts(start, end, chartIndex);
  }

  private _syncZoomToAllCharts(
    start: number,
    end: number,
    sourceChartIndex?: number
  ) {
    this._isSyncing = true;

    requestAnimationFrame(() => {
      this._chartComponents.forEach((chartComponent, index) => {
        if (index === sourceChartIndex) {
          return;
        }

        if ("zoom" in chartComponent) {
          chartComponent.zoom(start, end);
        }
      });

      this._isSyncing = false;
    });
  }

  public zoom(start: number, end: number) {
    this._syncZoomToAllCharts(start, end);
  }

  private _newestStateTime(): number {
    let newest = 0;
    for (const entity of this.historyData?.timeline ?? []) {
      newest = Math.max(
        newest,
        entity.data[entity.data.length - 1]?.last_changed ?? 0
      );
    }
    for (const unit of this.historyData?.line ?? []) {
      for (const entity of unit.data) {
        newest = Math.max(
          newest,
          entity.states[entity.states.length - 1]?.last_changed ?? 0
        );
      }
    }
    return newest;
  }

  private _isHistoryEmpty(): boolean {
    const historyDataEmpty =
      !this.historyData ||
      !this.historyData.timeline ||
      !this.historyData.line ||
      (this.historyData.timeline.length === 0 &&
        this.historyData.line.length === 0);
    return !this.isLoadingData && historyDataEmpty;
  }

  @eventOptions({ passive: true })
  private _saveScrollPos(e: HASSDomTargetEvent<HTMLDivElement>) {
    this._savedScrollPos = (e.target as HTMLDivElement).scrollTop;
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      /* height of single timeline chart = 60px */
      min-height: 60px;
    }

    :host([virtualize]) {
      height: 100%;
    }

    .info {
      text-align: center;
      line-height: 60px;
      color: var(--secondary-text-color);
    }

    .container {
      max-height: var(--history-max-height);
    }

    .entry-container {
      width: 100%;
      overflow: visible;
    }

    .entry-container.line {
      flex: 1;
      padding-top: 8px;
    }

    .entry-container:hover {
      z-index: 1;
    }

    :host([virtualize]) .entry-container {
      padding-left: 1px;
      padding-right: 1px;
      padding-inline-start: 1px;
      padding-inline-end: 1px;
    }

    .entry-container.timeline:first-child {
      margin-top: var(--timeline-top-margin);
    }

    .entry-container:not(:first-child) {
      border-top: 2px solid var(--divider-color);
      margin-top: 16px;
    }

    .entry-container.timeline:not(:first-child) {
      margin-top: var(--ha-space-8);
    }

    .container,
    lit-virtualizer {
      height: 100%;
      width: 100%;
    }

    lit-virtualizer {
      contain: size layout !important;
    }

    state-history-chart-timeline,
    state-history-chart-line {
      width: 100%;
    }

    ${chartPlaceholderStyles}
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "state-history-charts": StateHistoryCharts;
  }
}
