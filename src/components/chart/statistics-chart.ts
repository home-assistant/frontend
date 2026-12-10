import type {
  BarSeriesOption,
  LineSeriesOption,
} from "echarts/types/dist/shared";
import type { HassConfig, HassEntityStates } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { transform } from "../../common/decorators/transform";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";

import { formatDate } from "../../common/datetime/format_date";
import { formatDateTimeWithSeconds } from "../../common/datetime/format_date_time";
import { formatTimeWithSeconds } from "../../common/datetime/format_time";
import {
  formatNumber,
  formatNumberWithUnit,
  getNumberFormatOptions,
} from "../../common/number/format_number";
import { bidiIsolate } from "../../common/bidi";
import {
  apiContext,
  configContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../data/context";
import type {
  Statistics,
  StatisticsMetaData,
  StatisticType,
} from "../../data/recorder";
import { getStatisticMetadata, isExternalStatistic } from "../../data/recorder";
import type { Themes } from "../../data/ws-themes";
import type { HaECOption } from "../../resources/echarts/echarts";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../types";
import { getPeriodicAxisLabelConfig } from "./axis-label";
import type {
  ChartSelectMode,
  ChartTimeRange,
  CustomLegendOption,
  HaChartBase,
  ZoomSliderMode,
} from "./ha-chart-base";
import "./ha-chart-base";
import { chartPlaceholderStyles } from "./chart-placeholder";
import { sideTooltipPosition } from "./chart-tooltip-position";
import "./ha-chart-tooltip-marker";
import { generateStatisticsChartData } from "./statistics-chart-data";
import { createYAxisPrecisionBounds } from "./y-axis-fraction-digits";
import { SkeletonLoadingController } from "../skeleton/skeleton-loading-controller";

export const supportedStatTypeMap: Record<StatisticType, StatisticType> = {
  mean: "mean",
  min: "min",
  max: "max",
  sum: "sum",
  state: "sum",
  change: "sum",
};

// When the chart has a single entity, ha-chart-base falls back to raw series
// ids (`${statistic_id}-${type}`) for the legend (see _legendData branch at
// the bottom of _generateData). Strip the type suffix to recover statistic_id.
const STAT_TYPE_SUFFIXES = (
  Object.keys(supportedStatTypeMap) as StatisticType[]
).map((t) => `-${t}`);

@customElement("statistics-chart")
export class StatisticsChart extends LitElement {
  @property({ attribute: false }) public statisticsData?: Statistics;

  @property({ attribute: false }) public metadata?: Record<
    string,
    StatisticsMetaData
  >;

  @property({ attribute: false }) public names?: Record<string, string>;

  @property({ attribute: false }) public colors?: Record<
    string,
    string | undefined
  >;

  @property() public unit?: string;

  @property({ attribute: false }) public startTime?: Date;

  @property({ attribute: false }) public endTime?: Date;

  @property({ attribute: false })
  public statTypes: StatisticType[] = ["sum", "min", "mean", "max"];

  @property({ attribute: false }) public chartType:
    "line" | "line-stack" | "bar" | "bar-stack" = "line";

  @property({ attribute: false }) public minYAxis?: number;

  @property({ attribute: false }) public maxYAxis?: number;

  @property({ attribute: "fit-y-data", type: Boolean }) public fitYData = false;

  @property({ attribute: "hide-legend", type: Boolean }) public hideLegend =
    false;

  @property({ attribute: "logarithmic-scale", type: Boolean })
  public logarithmicScale = false;

  @property({ attribute: "is-loading-data", type: Boolean })
  public isLoadingData = false;

  protected readonly _skeletonLoading = new SkeletonLoadingController(
    this,
    () =>
      isComponentLoaded(this._hassConfig, "history") &&
      this.isLoadingData &&
      !this.statisticsData
  );

  @property({ attribute: "click-for-more-info", type: Boolean })
  public clickForMoreInfo = true;

  @property() public period?: string;

  @property({ attribute: "days-to-show", type: Number })
  public daysToShow?: number;

  @property({ type: String }) public height?: string;

  @property({ attribute: "expand-legend", type: Boolean })
  public expandLegend?: boolean;

  @property({ attribute: "select-mode" })
  public selectMode: ChartSelectMode = "none";

  @property({ attribute: "zoom-slider" })
  public zoomSlider: ZoomSliderMode = "auto";

  @property({ attribute: false }) public highlight?: ChartTimeRange;

  @query("ha-chart-base") private _chartBase?: HaChartBase;

  @state() private _chartData: (LineSeriesOption | BarSeriesOption)[] = [];

  @state() private _legendData: CustomLegendOption["data"];

  @state() private _statisticIds: string[] = [];

  @state() private _chartOptions?: HaECOption;

  @state() private _hiddenStats = new Set<string>();

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  // Series names are cached in _chartData, so a formatters swap (registries
  // changed) has to regenerate them.
  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, Themes>({
    transformer: ({ themes }) => themes,
  })
  // @ts-ignore regeneration trigger only, its value is never read
  private _themes!: Themes;

  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntityStates;

  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: HomeAssistant["entities"];

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _computedStyle?: CSSStyleDeclaration;

  private _yAxisFractionDigits = 1;

  public willUpdate(changedProps: PropertyValues) {
    if (
      changedProps.has("statisticsData") ||
      changedProps.has("statTypes") ||
      changedProps.has("chartType") ||
      changedProps.has("hideLegend") ||
      changedProps.has("_hiddenStats") ||
      changedProps.has("names") ||
      changedProps.has("_formatEntityName") ||
      (changedProps.has("_themes") && this.hasUpdated)
    ) {
      this._generateData();
    }
    if (
      !this.hasUpdated ||
      changedProps.has("unit") ||
      changedProps.has("period") ||
      changedProps.has("chartType") ||
      changedProps.has("minYAxis") ||
      changedProps.has("maxYAxis") ||
      changedProps.has("fitYData") ||
      changedProps.has("logarithmicScale") ||
      changedProps.has("hideLegend") ||
      changedProps.has("startTime") ||
      changedProps.has("endTime") ||
      changedProps.has("_legendData") ||
      changedProps.has("_chartData")
    ) {
      this._createOptions();
    }
  }

  public firstUpdated() {
    this._computedStyle = getComputedStyle(this);
  }

  protected render(): TemplateResult {
    if (!isComponentLoaded(this._hassConfig, "history")) {
      return html`<div class="info">
        ${this._i18n.localize("ui.components.history_charts.history_disabled")}
      </div>`;
    }

    if (this.isLoadingData && !this.statisticsData) {
      const label = this._i18n.localize(
        "ui.components.statistics_charts.loading_statistics"
      );

      // A chart given a height holds its space already, and its skeleton
      // fills it
      if (this.height) {
        return html`<div
          class="info"
          data-skeleton="block"
          style=${styleMap({ height: this.height })}
        >
          ${label}
        </div>`;
      }

      // Takes the space the chart will, so nothing moves when it arrives
      return html`<div class="placeholder-container">
        <div class="info placeholder" data-skeleton="block">${label}</div>
        ${
          this.hideLegend
            ? nothing
            : html`<div class="legend-placeholder" data-skeleton="text"></div>`
        }
      </div>`;
    }

    if (!this.statisticsData || !Object.keys(this.statisticsData).length) {
      return html`<div class="info">
        ${this._i18n.localize(
          "ui.components.statistics_charts.no_statistics_found"
        )}
      </div>`;
    }

    return html`
      <ha-chart-base
        .data=${this._chartData}
        .highlight=${this.highlight}
        .snapSelection=${this._snapSelection}
        .options=${this._chartOptions}
        .height=${this.height}
        .selectMode=${this.selectMode}
        .zoomSlider=${this.zoomSlider}
        style=${styleMap({ height: this.height })}
        @dataset-hidden=${this._datasetHidden}
        @dataset-unhidden=${this._datasetUnhidden}
        .expandLegend=${this.expandLegend}
        .clickLabelForMoreInfo=${
          this.clickForMoreInfo &&
          !this._statisticIds.every(isExternalStatistic)
        }
        @legend-label-click=${this._handleLegendLabelClick}
      ></ha-chart-base>
    `;
  }

  public resetZoom() {
    this._chartBase?.zoom(0, 100);
  }

  // A click selects the period that contains it, a drag every period it
  // touches
  private _snapSelection = (
    range: ChartTimeRange
  ): ChartTimeRange | undefined => {
    let start: number | undefined;
    let end: number | undefined;
    Object.entries(this.statisticsData ?? {}).forEach(
      ([statisticId, values]) => {
        if (this._hiddenStats.has(statisticId)) {
          return;
        }
        values.forEach((value) => {
          const touched =
            range.start === range.end
              ? value.start <= range.start && range.start < value.end
              : value.start < range.end && value.end > range.start;
          if (touched) {
            start = Math.min(start ?? value.start, value.start);
            end = Math.max(end ?? value.end, value.end);
          }
        });
      }
    );
    return start === undefined || end === undefined
      ? undefined
      : { start, end };
  };

  private _datasetHidden(ev: HASSDomEvent<HASSDomEvents["dataset-hidden"]>) {
    this._hiddenStats.add(ev.detail.id);
    this.requestUpdate("_hiddenStats");
  }

  private _datasetUnhidden(
    ev: HASSDomEvent<HASSDomEvents["dataset-unhidden"]>
  ) {
    this._hiddenStats.delete(ev.detail.id);
    this.requestUpdate("_hiddenStats");
  }

  private _handleLegendLabelClick(
    ev: HASSDomEvent<HASSDomEvents["legend-label-click"]>
  ) {
    const id = ev.detail.id;
    // External statistics aren't real entities; nothing to open.
    if (isExternalStatistic(id)) {
      return;
    }
    let entityId = id;
    if (!this._states[entityId]) {
      for (const suffix of STAT_TYPE_SUFFIXES) {
        if (id.endsWith(suffix)) {
          entityId = id.slice(0, -suffix.length);
          break;
        }
      }
    }
    if (this._states[entityId]) {
      fireEvent(this, "hass-more-info", { entityId });
    }
  }

  private _renderTooltip = (params: any) => {
    const rendered: Record<string, boolean> = {};
    const chartIsBar = this.chartType.startsWith("bar");
    const period = this.period;
    const rows: {
      time?: string;
      color: string;
      seriesName?: string;
      value: string;
    }[] = [];
    for (const param of params) {
      if (rendered[param.seriesIndex]) continue;
      // stacked lines are padded with null where a statistic has no data
      if (!chartIsBar && param.value[1] === null) continue;
      rendered[param.seriesIndex] = true;

      const statisticId = this._statisticIds[param.seriesIndex];
      const stateObj = this._states[statisticId];
      const entry = this._entities[statisticId];
      let rawValue: string;
      let rawTime: string;
      if (chartIsBar) {
        // For bar charts value is always second value.
        rawValue = String(param.value[1]);
        // Time value is third value (un-shifted date) if given, otherwise first value
        let startTime: Date;
        let endTime: Date | undefined;
        if (param.value[2]) {
          startTime = new Date(param.value[2]);
          if (param.value[3]) {
            endTime = new Date(param.value[3]);
          }
        } else {
          startTime = new Date(param.value[0]);
        }
        if (
          period === "year" ||
          period === "month" ||
          period === "week" ||
          period === "day"
        ) {
          // For year/month/day periods, show only the date
          rawTime =
            formatDate(startTime, this._i18n.locale, this._hassConfig) +
            (endTime && period !== "day"
              ? ` – ${formatDate(endTime, this._i18n.locale, this._hassConfig)}`
              : "");
        } else {
          // For other time periods, include time in render, and optionally show range
          // if we have an end time.
          rawTime =
            formatDateTimeWithSeconds(
              startTime,
              this._i18n.locale,
              this._hassConfig
            ) +
            (endTime
              ? ` – ${formatTimeWithSeconds(
                  endTime,
                  this._i18n.locale,
                  this._hassConfig
                )}`
              : "");
        }
      } else {
        // For lines max series can have 3 values, as the second value is the max-min to form a band
        rawValue = String(param.value[2] ?? param.value[1]);
        // Time value is always first value
        rawTime = formatDateTimeWithSeconds(
          new Date(param.value[0]),
          this._i18n.locale,
          this._hassConfig
        );
      }

      const options = getNumberFormatOptions(stateObj, entry) ?? {
        maximumFractionDigits: 2,
      };

      const value = formatNumberWithUnit(
        rawValue,
        this.unit,
        this._i18n.locale,
        options
      );

      rows.push({
        time: rows.length === 0 ? rawTime : undefined,
        color: String(param.color ?? ""),
        seriesName: param.seriesName,
        value,
      });
    }

    if (rows.length === 0) return nothing;

    return html`${rows.map(
      (row, i) =>
        html`${
            row.time ? html`${row.time}<br />` : nothing
          }<ha-chart-tooltip-marker
            .color=${row.color}
          ></ha-chart-tooltip-marker>
          ${row.seriesName}:
          <span dir="ltr">${row.value}</span
          >${i < rows.length - 1 ? html`<br />` : nothing}`
    )}`;
  };

  private _createOptions() {
    const dayDifference = this.daysToShow ?? 1;
    let minYAxis: number | ((values: { min: number }) => number) | undefined =
      this.minYAxis;
    let maxYAxis: number | ((values: { max: number }) => number) | undefined =
      this.maxYAxis;
    if (typeof minYAxis === "number") {
      if (this.fitYData) {
        minYAxis = ({ min }) =>
          Math.min(this._roundYAxis(min, Math.floor), this.minYAxis!);
      }
    } else if (this.logarithmicScale) {
      minYAxis = ({ min }) => {
        const value = min > 0 ? min * 0.95 : min * 1.05;
        return this._roundYAxis(value, Math.floor);
      };
    }
    if (typeof maxYAxis === "number") {
      if (this.fitYData) {
        maxYAxis = ({ max }) =>
          Math.max(this._roundYAxis(max, Math.ceil), this.maxYAxis!);
      }
    } else if (this.logarithmicScale) {
      maxYAxis = ({ max }) => {
        const value = max > 0 ? max * 1.05 : max * 0.95;
        return this._roundYAxis(value, Math.ceil);
      };
    }
    const endTime = this.endTime ?? new Date();
    let startTime = this.startTime;

    if (!startTime) {
      // set start time to the earliest point in the chart data
      this._chartData.forEach((series) => {
        if (!Array.isArray(series.data) || !series.data[0]) return;
        const firstPoint = series.data[0] as any;
        const timestamp = Array.isArray(firstPoint)
          ? firstPoint[0]
          : firstPoint.value?.[0];
        if (timestamp && (!startTime || new Date(timestamp) < startTime)) {
          startTime = new Date(timestamp);
        }
      });

      if (!startTime) {
        // Calculate default start time based on dayDifference
        startTime = new Date(
          endTime.getTime() - dayDifference * 24 * 3600 * 1000
        );
      }
    }

    const yAxisScale =
      this.chartType.startsWith("line") ||
      this.logarithmicScale ||
      minYAxis !== undefined ||
      maxYAxis !== undefined;
    this._chartOptions = {
      xAxis: [
        {
          id: "xAxis",
          type: "time",
          min: startTime,
          max: this.endTime,
          ...(this.period === "month" && {
            minInterval: 28 * 24 * 3600 * 1000,
            axisLabel: getPeriodicAxisLabelConfig(
              "month",
              this._i18n.locale,
              this._hassConfig
            ),
          }),
          ...(this.period === "year" && {
            minInterval: 365 * 24 * 3600 * 1000,
            axisLabel: getPeriodicAxisLabelConfig(
              "year",
              this._i18n.locale,
              this._hassConfig
            ),
          }),
        },
        {
          id: "hiddenAxis",
          type: "time",
          show: false,
        },
      ],
      yAxis: {
        type: this.logarithmicScale ? "log" : "value",
        name: bidiIsolate(this.unit),
        nameGap: 2,
        nameTextStyle: {
          align: "left",
        },
        position: "left",
        scale: yAxisScale,
        ...createYAxisPrecisionBounds({
          min: this._clampYAxis(minYAxis),
          max: this._clampYAxis(maxYAxis),
          unit: this.unit,
          // Bar charts stay anchored at 0, so precision must reflect the
          // 0-based range that is actually rendered.
          includeZero: !yAxisScale,
          onFractionDigits: (digits) => {
            this._yAxisFractionDigits = digits;
          },
        }),
        splitLine: {
          show: true,
        },
        axisLabel: {
          formatter: this._formatYAxisLabel,
        } as any,
      },
      legend: {
        type: "custom",
        show: !this.hideLegend,
        data: this._legendData,
      },
      grid: {
        top: 15,
        left: 1,
        right: 1,
        bottom: 0,
        containLabel: true,
      },
      tooltip: {
        trigger: "axis",
        renderMode: "html",
        position: sideTooltipPosition,
        confine: true,
        formatter: this._renderTooltip,
      },
    };
  }

  private _getStatisticsMetaData = memoizeOne(
    async (statisticIds: string[] | undefined) => {
      const statsMetadataArray = await getStatisticMetadata(
        this._api.callWS,
        statisticIds
      );
      const statisticsMetaData = {};
      statsMetadataArray.forEach((x) => {
        statisticsMetaData[x.statistic_id] = x;
      });
      return statisticsMetaData;
    }
  );

  private async _generateData() {
    if (!this.statisticsData) {
      return;
    }

    const statisticsMetaData =
      this.metadata ||
      (await this._getStatisticsMetaData(Object.keys(this.statisticsData)));

    const data = generateStatisticsChartData({
      states: this._states,
      formatEntityName: this._formatEntityName,
      localize: this._i18n.localize,
      statisticsData: this.statisticsData,
      statisticsMetaData,
      names: this.names,
      colors: this.colors,
      unit: this.unit,
      endTime: this.endTime,
      statTypes: this.statTypes,
      chartType: this.chartType,
      period: this.period,
      hideLegend: this.hideLegend,
      hiddenStats: this._hiddenStats,
      computedStyle: this._computedStyle || getComputedStyle(this),
      now: new Date(),
    });

    if (!data) {
      return;
    }

    this.unit = data.unit;
    this._yAxisFractionDigits = data.yAxisFractionDigits;
    this._chartData = data.datasets;
    const legendData =
      data.legendData.length > 1
        ? data.legendData.map(({ id, name, noLabelClick }) => ({
            id,
            name,
            noLabelClick,
          }))
        : // if there is only one entity, let the base chart handle the legend
          undefined;
    if (
      legendData?.length !== this._legendData?.length ||
      legendData?.some(
        (item, index) =>
          item.id !== this._legendData?.[index]?.id ||
          item.name !== this._legendData?.[index]?.name ||
          item.noLabelClick !== this._legendData?.[index]?.noLabelClick
      )
    ) {
      // only update the legend if it has changed or it will trigger options update
      this._legendData = legendData;
    }
    this._statisticIds = data.statisticIds;
  }

  private _clampYAxis(value?: number | ((values: any) => number)) {
    if (this.logarithmicScale) {
      // log(0) is -Infinity, so we need to set a minimum value
      if (typeof value === "number") {
        return Math.max(value, Number.EPSILON);
      }
      if (typeof value === "function") {
        return (values: any) => Math.max(value(values), Number.EPSILON);
      }
    }
    return value;
  }

  private _roundYAxis(value: number, roundingFn: (value: number) => number) {
    return Math.abs(value) < 1 ? value : roundingFn(value);
  }

  private _formatYAxisLabel = (value: number) =>
    formatNumber(value, this._i18n.locale, {
      minimumFractionDigits: value === 0 ? 0 : this._yAxisFractionDigits,
      maximumFractionDigits: this._yAxisFractionDigits,
    });

  static styles = css`
    :host {
      display: block;
      min-height: 60px;
    }
    .info {
      text-align: center;
      line-height: 60px;
      color: var(--secondary-text-color);
    }
    ${chartPlaceholderStyles}
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "statistics-chart": StatisticsChart;
  }
}
