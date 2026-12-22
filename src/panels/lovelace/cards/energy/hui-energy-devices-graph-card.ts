import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { mdiChartDonut, mdiChartBar } from "@mdi/js";
import { classMap } from "lit/directives/class-map";
import { keyed } from "lit/directives/keyed";
import memoizeOne from "memoize-one";
import type { BarSeriesOption, PieSeriesOption } from "echarts/charts";
import { PieChart } from "echarts/charts";
import type { ECElementEvent } from "echarts/types/dist/shared";
import type { PieDataItemOption } from "echarts/types/src/chart/pie/PieSeries";
import { getGraphColorByIndex } from "../../../../common/color/colors";
import { consume } from "../../../../common/decorators/consume";
import { formatNumberWithUnit } from "../../../../common/number/format_number";
import "../../../../components/chart/ha-chart-base";
import "../../../../components/chart/ha-chart-tooltip-marker";
import {
  entityStatesHubContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
  uiContext,
} from "../../../../data/context";
import type { EntityStatesHub } from "../../../../state/entity-states-hub";
import type { EnergyResourceType, EnergyData } from "../../../../data/energy";
import {
  computeConsumptionData,
  computeEnergyDeviceLabels,
  computeEnergyStatisticArea,
  energySourcesByType,
  getSummedData,
  validateEnergyCollectionKey,
} from "../../../../data/energy";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import { MobileAwareMixin } from "../../../../mixins/mobile-aware-mixin";
import {
  calculateStatisticSumGrowth,
  getStatisticLabel,
  isExternalStatistic,
} from "../../../../data/recorder";
import type {
  HomeAssistant,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
  HomeAssistantUI,
} from "../../../../types";
import type { LovelaceCard } from "../../types";
import type {
  DevicesGraphCardConfig,
  EnergyCardDevicesGraphConfig,
} from "../types";
import type { HaECOption } from "../../../../resources/echarts/echarts";
import "../../../../components/ha-card";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { fireEvent } from "../../../../common/dom/fire_event";
import "../../../../components/ha-icon-button";
import {
  loadResourceSetting,
  saveResourceSetting,
} from "./common/resource-storage";
import { getEnergyColor } from "./common/color";
import type { CustomLegendOption } from "../../../../components/chart/ha-chart-base";
import { getResourceDevices } from "../../../../data/energy-resources";

const CHART_TYPE_SETTING = "devices-graph-chart-type";

const HIDDEN_STATS_SETTING = "devices-pie-hidden-stats";

@customElement("hui-energy-devices-graph-card")
export class HuiEnergyDevicesGraphCard
  extends MobileAwareMixin(LitElement)
  implements LovelaceCard
{
  public static async getConfigElement() {
    await import("../../editor/config-elements/hui-energy-devices-card-editor");
    return document.createElement("hui-energy-devices-card-editor");
  }

  /** The resource of the legacy card types, which have none in their config */
  protected readonly defaultResource: EnergyResourceType = "electricity";

  @state() private _config?: EnergyCardDevicesGraphConfig;

  @state() private _resource: EnergyResourceType = "electricity";

  public static getStubConfig(
    _hass: HomeAssistant,
    _entities: string[],
    _entitiesFill: string[]
  ): DevicesGraphCardConfig {
    return {
      type: "energy-devices-graph",
    };
  }

  @state() private _chartData: (BarSeriesOption | PieSeriesOption)[] = [];

  @state() private _data?: EnergyData;

  @state() private _legendData: NonNullable<CustomLegendOption["data"]> = [];

  @state() private _chartType?: "bar" | "pie";

  @state() private _hiddenStats: string[] = [];

  private _compoundStats: string[] = [];

  private _deviceLabels: Record<string, string> = {};

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  // Read on demand for labels, so state changes don't rerender the card
  @consume({ context: entityStatesHubContext, subscribe: true })
  private _hub!: EntityStatesHub;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  @consume({ context: uiContext, subscribe: true })
  private _ui!: HomeAssistantUI;

  constructor() {
    super();
    new EnergyCollectionController(this, {
      config: () => this._config,
      onData: (data) => {
        this._data = data;
        this._getStatistics(data);
      },
    });
  }

  public getCardSize(): Promise<number> | number {
    return 3;
  }

  public setConfig(config: EnergyCardDevicesGraphConfig): void {
    if (config.collection_key) {
      validateEnergyCollectionKey(config.collection_key);
    }
    const resource = config.resource ?? this.defaultResource;
    if (resource !== this._resource || !this._config) {
      this._resource = resource;
      this._chartType = loadResourceSetting(resource, CHART_TYPE_SETTING);
      this._hiddenStats =
        loadResourceSetting<string[]>(resource, HIDDEN_STATS_SETTING) ?? [];
    }
    this._config = config;
  }

  private _setChartType(chartType: "bar" | "pie") {
    this._chartType = chartType;
    saveResourceSetting(this._resource, CHART_TYPE_SETTING, chartType);
  }

  private _setHiddenStats(hiddenStats: string[]) {
    this._hiddenStats = hiddenStats;
    saveResourceSetting(this._resource, HIDDEN_STATS_SETTING, hiddenStats);
  }

  private _getUnit(): string {
    return this._data?.units[this._resource] ?? "";
  }

  private _getAllowedModes(): ("bar" | "pie")[] {
    // Empty array or undefined = allow all modes
    if (!this._config?.modes || this._config.modes.length === 0) {
      return ["bar", "pie"];
    }
    return this._config.modes;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);

    if (changedProps.has("_config") && this._config) {
      const allowedModes = this._getAllowedModes();

      // If _chartType is not set or not in allowed modes, use first from config
      if (!this._chartType || !allowedModes.includes(this._chartType)) {
        this._setChartType(allowedModes[0]);
      }
      if (this._data) {
        this._getStatistics(this._data);
      }
    }
  }

  protected render() {
    if (!this._config || !this._chartType) {
      return nothing;
    }

    const modes = this._getAllowedModes();

    return html`
      <ha-card>
        <div class="card-header">
          <span>${this._config.title ? this._config.title : nothing}</span>
          ${
            modes.length > 1
              ? html`
                  <ha-icon-button
                    .path=${
                      this._chartType === "pie" ? mdiChartBar : mdiChartDonut
                    }
                    .label=${this._i18n.localize(
                      "ui.panel.lovelace.cards.energy.energy_devices_graph.change_chart_type"
                    )}
                    @click=${this._handleChartTypeChange}
                  ></ha-icon-button>
                `
              : nothing
          }
        </div>
        <div
          class="content ${classMap({
            "has-header": !!this._config.title,
          })}"
        >
          ${keyed(
            this._resource,
            html`<ha-chart-base
              .data=${this._chartData}
              .options=${this._createOptions(
                this._chartType,
                this._legendData,
                this._hiddenStats,
                this._getUnit()
              )}
              .height=${`${Math.max(modes.includes("pie") ? 300 : 100, (this._legendData?.length || 0) * 28 + 50)}px`}
              .sonificationLabelFormatter=${this._sonificationLabel}
              .extraComponents=${[PieChart]}
              .expandLegend=${this._config.expand_legend}
              ?loading=${!this._data}
              click-label-for-more-info
              @chart-click=${this._handleChartClick}
              @dataset-hidden=${this._datasetHidden}
              @dataset-unhidden=${this._datasetUnhidden}
              @legend-label-click=${this._handleLegendLabelClick}
            ></ha-chart-base>`
          )}
        </div>
      </ha-card>
    `;
  }

  private _renderTooltip = (params: any) => {
    const deviceName = this._getDeviceName(params.name);
    const area = computeEnergyStatisticArea(this._registries, params.name);
    const energy = params.value[0] as number;
    const formatOptions =
      energy < 0.1 ? { maximumFractionDigits: 3 } : undefined;
    const formattedEnergy = formatNumberWithUnit(
      energy,
      this._getUnit(),
      this._i18n.locale,
      formatOptions
    );
    const formattedPercent = params.percent
      ? formatNumberWithUnit(params.percent, "%", this._i18n.locale)
      : undefined;
    const value = formattedPercent
      ? `${formattedEnergy} (${formattedPercent})`
      : formattedEnergy;
    return html`<h4 style="text-align: center; margin: 0;">${deviceName}</h4>
      ${
        area
          ? html`<div
              style="text-align: center; color: var(--secondary-text-color);"
            >
              ${area}
            </div>`
          : nothing
      }
      <ha-chart-tooltip-marker
        .color=${String(params.color ?? "")}
      ></ha-chart-tooltip-marker>
      ${params.seriesName}:
      <div style="direction:ltr; display: inline;">${value}</div>`;
  };

  private _createOptions = memoizeOne(
    (
      chartType: "bar" | "pie",
      legendData: typeof this._legendData,
      hiddenStats: string[],
      unit: string
    ): HaECOption => {
      const selected = Object.fromEntries(hiddenStats.map((id) => [id, false]));
      if (chartType === "bar") {
        const legend: CustomLegendOption = {
          type: "custom",
          show: true,
          position: "y-axis",
          data: [
            ...legendData.filter((d) => !hiddenStats.includes(d.id!)),
            ...legendData.filter((d) => hiddenStats.includes(d.id!)),
          ].map(({ value: _value, ...item }) => item),
          selected,
        };
        return {
          grid: {
            top: 0,
            bottom: 24,
            left: 8,
            right: 40,
          },
          tooltip: {
            show: true,
            formatter: this._renderTooltip,
          },
          xAxis: {
            show: true,
            type: "value",
            name: unit,
            axisPointer: {
              show: false,
            },
          },
          yAxis: { show: true, type: "category" },
          legend,
        };
      }
      return {
        tooltip: {
          show: true,
          formatter: this._renderTooltip,
        },
        xAxis: { show: false },
        yAxis: { show: false },
        legend: {
          type: "custom",
          show: true,
          data: legendData,
          selected,
        },
      };
    }
  );

  // The chart data is keyed on statistic ids, which is what Chart2Music would
  // otherwise announce. Names that aren't statistics — the untracked slice —
  // are already display text, so those stay as they are.
  private _sonificationLabel = (label: string): string | undefined =>
    this._deviceLabels[label] || this._data?.statsMetadata[label]
      ? this._getDeviceName(label)
      : undefined;

  private _getDeviceName(statisticId: string): string {
    const suffix = this._compoundStats.includes(statisticId)
      ? ` (${this._i18n.localize("ui.panel.lovelace.cards.energy.energy_devices_graph.untracked")})`
      : "";
    return (
      // The untracked slice is not a statistic, so it has no label.
      (this._deviceLabels[statisticId] ||
        getStatisticLabel(
          this._hub.states,
          this._formatters.formatEntityName,
          statisticId,
          this._data?.statsMetadata[statisticId]
        )) + suffix
    );
  }

  private async _getStatistics(energyData: EnergyData): Promise<void> {
    const data = energyData.stats;
    const compareData = energyData.statsCompare;
    const unit = this._getUnit();
    const isElectricity = this._resource === "electricity";

    const chartData: NonNullable<(BarSeriesOption | PieSeriesOption)["data"]> =
      [];
    const chartDataCompare: NonNullable<
      (BarSeriesOption | PieSeriesOption)["data"]
    > = [];

    const datasets: (BarSeriesOption | PieSeriesOption)[] = [
      {
        type: this._chartType,
        radius: [compareData ? "50%" : "40%", "70%"],
        universalTransition: true,
        name: this._i18n.localize(
          isElectricity
            ? "ui.panel.lovelace.cards.energy.energy_devices_graph.energy_usage"
            : "ui.panel.lovelace.cards.energy.energy_devices_graph.consumption"
        ),
        itemStyle: {
          borderRadius: this._chartType === "bar" ? [0, 4, 4, 0] : 4,
        },
        data: chartData,
        barWidth: compareData ? 10 : 20,
        cursor: "default",
        minShowLabelAngle: 15,
        label:
          this._chartType === "pie"
            ? {
                formatter: ({ name }) => this._getDeviceName(name),
                overflow: "break",
                alignTo: this._isMobileSize ? "edge" : "none",
                edgeDistance: 1,
              }
            : undefined,
        labelLine: {
          length2: 10,
        },
      } as BarSeriesOption | PieSeriesOption,
    ];

    if (compareData) {
      datasets.push({
        type: this._chartType,
        radius: ["30%", "50%"],
        universalTransition: true,
        name: this._i18n.localize(
          isElectricity
            ? "ui.panel.lovelace.cards.energy.energy_devices_graph.previous_energy_usage"
            : "ui.panel.lovelace.cards.energy.energy_devices_graph.previous_consumption"
        ),
        itemStyle: {
          borderRadius: this._chartType === "bar" ? [0, 4, 4, 0] : 4,
        },
        data: chartDataCompare,
        barWidth: 10,
        cursor: "default",
        label: this._chartType === "pie" ? { show: false } : undefined,
        emphasis:
          this._chartType === "pie"
            ? {
                focus: "series",
                blurScope: "global",
              }
            : undefined,
      } as BarSeriesOption | PieSeriesOption);
    }

    const computedStyle = getComputedStyle(this);

    const devices =
      this._resource === "electricity"
        ? getResourceDevices(energyData.prefs, "electricity")
        : getResourceDevices(energyData.prefs, this._resource);

    this._compoundStats = devices
      .map((d) => d.included_in_stat)
      .filter(Boolean) as string[];

    this._deviceLabels = computeEnergyDeviceLabels(
      this._hub.states,
      this._formatters.formatEntityName,
      devices,
      energyData.statsMetadata
    );
    const devicesTotals: Record<string, number> = {};
    devices.forEach((device) => {
      devicesTotals[device.stat_consumption] =
        device.stat_consumption in data
          ? calculateStatisticSumGrowth(data[device.stat_consumption]) || 0
          : 0;
    });
    const devicesTotalsCompare: Record<string, number> = {};
    if (compareData) {
      devices.forEach((device) => {
        devicesTotalsCompare[device.stat_consumption] =
          device.stat_consumption in compareData
            ? calculateStatisticSumGrowth(
                compareData[device.stat_consumption]
              ) || 0
            : 0;
      });
    }
    devices.forEach((device, idx) => {
      let value = devicesTotals[device.stat_consumption];
      if (!this._config?.hide_compound_stats) {
        const childSum = devices.reduce((acc, d) => {
          if (d.included_in_stat === device.stat_consumption) {
            return acc + devicesTotals[d.stat_consumption];
          }
          return acc;
        }, 0);
        value -= Math.min(value, childSum);
      } else if (this._compoundStats.includes(device.stat_consumption)) {
        return;
      }
      const color = getGraphColorByIndex(idx, computedStyle);

      chartData.push({
        id: device.stat_consumption,
        value: [value, device.stat_consumption] as any,
        name: device.stat_consumption,
        itemStyle: {
          color: color + "7F",
          borderColor: color,
        },
      });

      if (compareData) {
        let compareValue =
          device.stat_consumption in compareData
            ? calculateStatisticSumGrowth(
                compareData[device.stat_consumption]
              ) || 0
            : 0;
        const compareChildSum = devices.reduce((acc, d) => {
          if (d.included_in_stat === device.stat_consumption) {
            return acc + devicesTotalsCompare[d.stat_consumption];
          }
          return acc;
        }, 0);
        compareValue -= Math.min(compareValue, compareChildSum);

        chartDataCompare.push({
          id: device.stat_consumption,
          value: [compareValue, device.stat_consumption] as any,
          name: device.stat_consumption,
          itemStyle: {
            color: color + "32",
            borderColor: color + "7F",
          },
        });
      }
    });

    if (this._chartType === "pie") {
      const pieChartData = chartData as NonNullable<PieSeriesOption["data"]>;
      let totalUsed: number;
      let compareTotalUsed: number;
      let showUntracked: boolean;
      if (this._resource === "electricity") {
        const { summedData, compareSummedData } = getSummedData(energyData);
        const { consumption, compareConsumption } = computeConsumptionData(
          summedData,
          compareSummedData
        );
        totalUsed = consumption.total.used_total;
        compareTotalUsed = compareConsumption?.total.used_total ?? 0;
        showUntracked =
          "from_grid" in summedData ||
          "solar" in summedData ||
          "from_battery" in summedData ||
          "home" in summedData;
      } else {
        const sources =
          energySourcesByType(energyData.prefs)[this._resource] ?? [];
        const sumSources = (stats: EnergyData["stats"]) =>
          sources.reduce(
            (acc, s) =>
              acc +
              (calculateStatisticSumGrowth(stats[s.stat_energy_from]) || 0),
            0
          );
        showUntracked = sources.length > 0;
        totalUsed = sumSources(data);
        compareTotalUsed = compareData ? sumSources(compareData) : 0;
      }
      const untracked = showUntracked
        ? totalUsed -
          pieChartData.reduce(
            (acc: number, d) => acc + (d as PieDataItemOption).value![0],
            0
          )
        : 0;
      if (untracked > 0) {
        const color = getEnergyColor(
          computedStyle,
          this._ui.themes.darkMode,
          false,
          false,
          "--history-unknown-color"
        );
        pieChartData.push({
          id: "untracked",
          value: [untracked, "untracked"] as any,
          name: this._i18n.localize(
            "ui.panel.lovelace.cards.energy.energy_devices_graph.untracked_consumption"
          ),
          itemStyle: {
            color: color + "7F",
            borderColor: color,
          },
        });
        if (compareData) {
          const compareUntracked =
            compareTotalUsed -
            chartDataCompare.reduce(
              (acc: number, d: any) => acc + d.value[0],
              0
            );
          if (compareUntracked > 0) {
            chartDataCompare.push({
              id: "untracked",
              value: [compareUntracked, "untracked"] as any,
              name: this._i18n.localize(
                "ui.panel.lovelace.cards.energy.energy_devices_graph.untracked_consumption"
              ),
              itemStyle: {
                color: color + "32",
                borderColor: color + "7F",
              },
            });
          }
        }
      }
      const totalChart = pieChartData.reduce(
        (acc: number, d) =>
          this._hiddenStats.includes((d as PieDataItemOption).id as string)
            ? acc
            : acc + (d as PieDataItemOption).value![0],
        0
      );
      datasets.push({
        type: "pie",
        radius: ["0%", compareData ? "30%" : "40%"],
        name: this._i18n.localize(
          "ui.panel.lovelace.cards.energy.energy_devices_graph.total_energy_usage"
        ),
        data: [totalChart],
        label: {
          show: true,
          position: "center",
          color: computedStyle.getPropertyValue("--secondary-text-color"),
          fontSize: computedStyle.getPropertyValue("--ha-font-size-m"),
          lineHeight: 24,
          fontWeight: "bold",
          formatter: `{a}\n${formatNumberWithUnit(totalChart, unit, this._i18n.locale)}`,
        },
        cursor: "default",
        itemStyle: {
          color: "rgba(0, 0, 0, 0)",
        },
        tooltip: {
          show: false,
        },
      });
    }

    chartData.sort((a: any, b: any) => b.value[0] - a.value[0]);
    if (
      this._config?.max_devices &&
      chartData.length > this._config.max_devices
    ) {
      chartData.splice(this._config.max_devices);
    }

    this._legendData = chartData.map((d) => {
      const id = (d as any).id as string;
      return {
        ...d,
        name: this._getDeviceName(d.name),
        value: formatNumberWithUnit(d.value[0], unit, this._i18n.locale),
        // Untracked is synthetic and external statistics aren't real entities,
        // so their labels can't open more-info; fall back to toggling visibility.
        noLabelClick:
          id === "untracked" ||
          isExternalStatistic(id) ||
          !this._hub.states.has(id),
      };
    });
    // filter out hidden stats in place
    for (let i = chartData.length - 1; i >= 0; i--) {
      if (this._hiddenStats.includes((chartData[i] as any).id)) {
        chartData.splice(i, 1);
      }
    }

    if (compareData) {
      const compareById = new Map(
        chartDataCompare.map((d2) => [(d2 as any).id as string, d2] as const)
      );
      datasets[1].data = chartData.map((d) =>
        compareById.get(d.id)
      ) as typeof chartDataCompare;
    }

    this._chartData = datasets;
    await this.updateComplete;
  }

  private _handleChartClick(e: CustomEvent<ECElementEvent>): void {
    if (
      e.detail.seriesType === "pie" &&
      e.detail.event?.target?.type === "tspan" // label
    ) {
      const id = (e.detail.data as any).id as string;
      if (id !== "untracked" && !isExternalStatistic(id) && this._hub.get(id)) {
        fireEvent(this, "hass-more-info", {
          entityId: id,
        });
      }
    }
  }

  private _handleLegendLabelClick(
    ev: HASSDomEvent<HASSDomEvents["legend-label-click"]>
  ) {
    const entityId = ev.detail.id;
    if (isExternalStatistic(entityId) || !this._hub.get(entityId)) {
      return;
    }
    fireEvent(this, "hass-more-info", { entityId });
  }

  private _handleChartTypeChange(): void {
    if (!this._chartType) {
      return;
    }
    const allowedModes = this._getAllowedModes();
    const currentIndex = allowedModes.indexOf(this._chartType);
    const nextIndex = (currentIndex + 1) % allowedModes.length;
    this._setChartType(allowedModes[nextIndex]);
    this._getStatistics(this._data!);
  }

  private _datasetHidden(ev: CustomEvent<{ id: string }>) {
    const hiddenStats =
      loadResourceSetting<string[]>(this._resource, HIDDEN_STATS_SETTING) ?? [];
    this._setHiddenStats(
      hiddenStats.includes(ev.detail.id)
        ? hiddenStats
        : [...hiddenStats, ev.detail.id]
    );
    this._getStatistics(this._data!);
  }

  private _datasetUnhidden(ev: CustomEvent<{ id: string }>) {
    const hiddenStats =
      loadResourceSetting<string[]>(this._resource, HIDDEN_STATS_SETTING) ?? [];
    this._setHiddenStats(hiddenStats.filter((stat) => stat !== ev.detail.id));
    this._getStatistics(this._data!);
  }

  static styles = css`
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 0;
    }
    .content {
      padding: 16px;
    }
    .has-header {
      padding-top: 0;
    }
    ha-chart-base {
      --chart-max-height: none;
    }
    ha-icon-button {
      transform: rotate(90deg);
      color: var(--secondary-text-color);
      cursor: pointer;
    }
  `;
}

@customElement("hui-water-devices-graph-card")
class HuiWaterDevicesGraphCard extends HuiEnergyDevicesGraphCard {
  protected readonly defaultResource = "water";

  public static getStubConfig(): DevicesGraphCardConfig {
    return { type: "water-devices-graph" };
  }
}

@customElement("hui-gas-devices-graph-card")
class HuiGasDevicesGraphCard extends HuiEnergyDevicesGraphCard {
  protected readonly defaultResource = "gas";

  public static getStubConfig(): DevicesGraphCardConfig {
    return { type: "gas-devices-graph" };
  }
}

@customElement("hui-heat-devices-graph-card")
class HuiHeatDevicesGraphCard extends HuiEnergyDevicesGraphCard {
  protected readonly defaultResource = "heat";

  public static getStubConfig(): DevicesGraphCardConfig {
    return { type: "heat-devices-graph" };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-energy-devices-graph-card": HuiEnergyDevicesGraphCard;
    "hui-water-devices-graph-card": HuiWaterDevicesGraphCard;
    "hui-gas-devices-graph-card": HuiGasDevicesGraphCard;
    "hui-heat-devices-graph-card": HuiHeatDevicesGraphCard;
  }
}
