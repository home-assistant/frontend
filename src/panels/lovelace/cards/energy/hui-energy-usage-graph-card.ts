import { endOfToday, isToday, startOfToday } from "date-fns";
import type { HassConfig, HassEntities } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import type { BarSeriesOption, LineSeriesOption } from "echarts/charts";
import type { TopLevelFormatterParams } from "echarts/types/dist/shared";
import { getEnergyColor } from "./common/color";
import { sumEnergyStatistics } from "./common/sum-statistics";
import { consume } from "../../../../common/decorators/consume";
import { transform } from "../../../../common/decorators/transform";
import { formatNumber } from "../../../../common/number/format_number";
import "../../../../components/chart/ha-chart-base";
import { computeYAxisFractionDigits } from "../../../../components/chart/y-axis-fraction-digits";
import "../../../../components/ha-card";
import "./common/hui-energy-graph-chip";
import {
  configContext,
  formattersContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../../../data/context";
import type {
  EnergyData,
  EnergySumData,
  EnergyConsumptionData,
  GridSourceTypeEnergyPreference,
} from "../../../../data/energy";
import {
  calculateGridNetCost,
  computeConsumptionData,
  energySourcesByType,
  getBatteryEnergyStatIds,
  getBatteryFlowStatIds,
  getBatteryName,
  getSuggestedPeriod,
  getSummedData,
  validateEnergyCollectionKey,
} from "../../../../data/energy";
import { EnergyCollectionController } from "../../../../data/energy-collection-controller";
import type { Statistics, StatisticsMetaData } from "../../../../data/recorder";
import { getStatisticLabel } from "../../../../data/recorder";
import type { FrontendLocaleData } from "../../../../data/translation";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../../types";
import type { LovelaceCard } from "../../types";
import type { EnergyUsageGraphCardConfig } from "../types";
import {
  type EnergyDataPoint,
  fillDataGapsAndRoundCaps,
  generateFillBuckets,
  getCommonOptions,
  getCompareTransform,
  getPeriodMidpointOffset,
} from "./common/energy-chart-options";
import type { HaECOption } from "../../../../resources/echarts/echarts";
import type { CustomLegendOption } from "../../../../components/chart/ha-chart-base";
import { buildCombinedUsed } from "./energy-usage-graph-combined-used";
import { temperatureOverlaySeries } from "./common/temperature-overlay";

const colorPropertyMap = {
  to_grid: "--energy-grid-return-color",
  to_battery: "--energy-battery-in-color",
  from_grid: "--energy-grid-consumption-color",
  used_grid: "--energy-grid-consumption-color",
  used_solar: "--energy-solar-color",
  from_battery: "--energy-battery-out-color",
  used_battery: "--energy-battery-out-color",
  used_home: "--primary-color",
};

interface BatteryStatIds {
  // Series of batteries with direction statistics, by series key
  series: Record<"to_battery" | "from_battery", Record<string, string[]>>;
  // Every statistic of a category, for combined sources
  combined: Record<"to_battery" | "from_battery", string[]>;
}

const stackOrder = {
  to_battery: 1,
  to_grid: 2,
  used_solar: 3,
  from_battery: 4,
  used_battery: 4,
  from_grid: 5,
  used_grid: 5,
  used_home: 6,
};

@customElement("hui-energy-usage-graph-card")
export class HuiEnergyUsageGraphCard
  extends LitElement
  implements LovelaceCard
{
  public static async getConfigElement() {
    await import("../../editor/config-elements/hui-energy-graph-card-editor");
    return document.createElement("hui-energy-graph-card-editor");
  }

  @state() private _config?: EnergyUsageGraphCardConfig;

  public static getStubConfig(
    _hass: HomeAssistant,
    _entities: string[],
    _entitiesFill: string[]
  ): EnergyUsageGraphCardConfig {
    return {
      type: "energy-usage-graph",
    };
  }

  @state() private _chartData: (BarSeriesOption | LineSeriesOption)[] = [];

  @state() private _hasTemperature = false;

  @state() private _yAxisFractionDigits = 1;

  @state() private _legendData?: CustomLegendOption["data"];

  @state() private _start = startOfToday();

  @state() private _end = endOfToday();

  @state() private _compareStart?: Date;

  @state() private _compareEnd?: Date;

  @state() private _total?: number;

  @state() private _totalCost?: number;

  private _data?: EnergyData;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @consume({ context: statesContext, subscribe: true })
  private _states!: HassEntities;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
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

  public setConfig(config: EnergyUsageGraphCardConfig): void {
    if (config.collection_key) {
      validateEnergyCollectionKey(config.collection_key);
    }
    this._config = config;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    const oldUi = changedProps.get("_ui") as HomeAssistantUI | undefined;
    if (
      this._data &&
      (changedProps.has("_config") ||
        (changedProps.has("_ui") &&
          (oldUi?.themes !== this._ui.themes ||
            oldUi?.selectedTheme !== this._ui.selectedTheme)))
    ) {
      this._getStatistics(this._data);
    }
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const totalCost =
      this._totalCost !== undefined && this._hassConfig.currency
        ? formatNumber(this._totalCost, this._i18n.locale, {
            style: "currency",
            currency: this._hassConfig.currency,
          })
        : undefined;

    return html`
      <ha-card>
        ${
          this._config.title
            ? html` <div class="card-header">
                <span>${this._config.title}</span>
                <div class="chips">
                  ${
                    this._total
                      ? html`<hui-energy-graph-chip
                          .tooltip=${this._formatTotal(this._total)}
                        >
                          ${this._i18n.localize(
                            "ui.panel.lovelace.cards.energy.energy_usage_graph.total_usage",
                            {
                              num: formatNumber(this._total, this._i18n.locale),
                            }
                          )}
                        </hui-energy-graph-chip>`
                      : nothing
                  }
                  ${
                    totalCost
                      ? html`<hui-energy-graph-chip
                          .tooltip=${this._i18n.localize(
                            "ui.panel.lovelace.cards.energy.energy_usage_graph.total_cost",
                            { cost: totalCost }
                          )}
                        >
                          ${totalCost}
                        </hui-energy-graph-chip>`
                      : nothing
                  }
                </div>
              </div>`
            : nothing
        }
        <div
          class="content ${classMap({
            "has-header": !!this._config.title,
          })}"
        >
          <ha-chart-base
            .data=${this._chartData}
            .options=${this._createOptions(
              this._start,
              this._end,
              this._i18n.locale,
              this._hassConfig,
              this._compareStart,
              this._compareEnd,
              this._yAxisFractionDigits,
              this._legendData,
              this._hasTemperature
                ? (this._data?.temperatureUnit ?? null)
                : null
            )}
            chart-type="bar"
            .expandLegend=${this._config.expand_legend}
          ></ha-chart-base>
          ${
            !this._chartData.some(
              (dataset) => dataset.type === "bar" && dataset.data!.length
            )
              ? html`<div class="no-data">
                  ${
                    isToday(this._start)
                      ? this._i18n.localize(
                          "ui.panel.lovelace.cards.energy.no_data"
                        )
                      : this._i18n.localize(
                          "ui.panel.lovelace.cards.energy.no_data_period"
                        )
                  }
                </div>`
              : ""
          }
        </div>
      </ha-card>
    `;
  }

  private _formatTotal = (total: number) =>
    this._i18n.localize(
      "ui.panel.lovelace.cards.energy.energy_usage_graph.total_consumed",
      { num: formatNumber(total, this._i18n.locale) }
    );

  private _createOptions = memoizeOne(
    (
      start: Date,
      end: Date,
      locale: FrontendLocaleData,
      config: HassConfig,
      compareStart: Date | undefined,
      compareEnd: Date | undefined,
      yAxisFractionDigits: number,
      legendData?: CustomLegendOption["data"],
      temperatureUnit: string | null = null
    ): HaECOption => {
      const commonOptions = getCommonOptions(
        start,
        end,
        locale,
        config,
        "kWh",
        compareStart,
        compareEnd,
        this._formatTotal,
        false,
        yAxisFractionDigits,
        undefined,
        temperatureUnit
      );
      const tooltip = commonOptions.tooltip;
      const baseFormatter =
        tooltip &&
        !Array.isArray(tooltip) &&
        typeof tooltip.formatter === "function"
          ? tooltip.formatter
          : undefined;
      const options: HaECOption = {
        ...commonOptions,
        legend: {
          show: this._config?.show_legend !== false,
          type: "custom",
          data: legendData,
        },
        tooltip: {
          ...commonOptions.tooltip,
          formatter: (params: TopLevelFormatterParams) => {
            if (!Array.isArray(params)) {
              return nothing;
            }
            const sorted = [...params].sort((a, b) => {
              const aValue = (a.value as number[])?.[1];
              const bValue = (b.value as number[])?.[1];
              if (aValue > 0 && bValue < 0) {
                return -1;
              }
              if (bValue > 0 && aValue < 0) {
                return 1;
              }
              if (aValue > 0) {
                return b.componentIndex - a.componentIndex;
              }
              return a.componentIndex - b.componentIndex;
            });
            return baseFormatter ? baseFormatter(sorted) : nothing;
          },
        },
      };
      return options;
    }
  );

  private _getStatistics(energyData: EnergyData): void {
    if (!this.isConnected) {
      return;
    }

    const combine =
      this._config!.combine_sources ?? energyData.combineSources ?? false;
    const combineTypes = new Set<string>(
      (["grid", "battery"] as const).filter(
        (type) =>
          combine &&
          energyData.prefs.energy_sources.filter(
            (source) => source.type === type
          ).length > 1
      )
    );
    const datasets: BarSeriesOption[] = [];

    let yMin = Infinity;
    let yMax = -Infinity;
    const trackY = (v: number) => {
      if (v < yMin) yMin = v;
      if (v > yMax) yMax = v;
    };

    const statIds: {
      to_grid?: string[];
      from_grid?: string[];
      solar?: string[];
      to_battery?: string[];
      from_battery?: string[];
    } = {};

    const statLabels: {
      to_grid: Record<string, string>;
      from_grid: Record<string, string>;
      to_battery: Record<string, string>;
      from_battery: Record<string, string>;
    } = {
      to_grid: {},
      from_grid: {},
      to_battery: {},
      from_battery: {},
    };

    const batteryStatIds: BatteryStatIds = {
      series: { to_battery: {}, from_battery: {} },
      combined: { to_battery: [], from_battery: [] },
    };

    for (const source of energyData.prefs.energy_sources) {
      if (source.type === "solar") {
        if (statIds.solar) {
          statIds.solar.push(source.stat_energy_from);
        } else {
          statIds.solar = [source.stat_energy_from];
        }
        continue;
      }

      if (source.type === "battery") {
        const { charge, discharge } = getBatteryEnergyStatIds(source);
        const chargeKey = charge[0];
        const dischargeKey = discharge[0];
        if (statIds.to_battery) {
          statIds.to_battery.push(chargeKey);
          statIds.from_battery!.push(dischargeKey);
        } else {
          statIds.to_battery = [chargeKey];
          statIds.from_battery = [dischargeKey];
        }
        batteryStatIds.combined.to_battery.push(...charge);
        batteryStatIds.combined.from_battery.push(...discharge);
        const flows = getBatteryFlowStatIds(source);
        if (flows) {
          // Discharge shows only what reached the home
          batteryStatIds.series.to_battery[chargeKey] = charge;
          batteryStatIds.series.from_battery[dischargeKey] =
            flows.battery_to_home ? [flows.battery_to_home] : [];
        }
        const name = getBatteryName(
          this._states,
          this._formatters.formatEntityName,
          source,
          energyData.statsMetadata
        );
        if (name) {
          statLabels.to_battery[chargeKey] = this._i18n.localize(
            "ui.panel.lovelace.cards.energy.energy_sources_table.named_battery_charged",
            { name }
          );
          statLabels.from_battery[dischargeKey] = this._i18n.localize(
            "ui.panel.lovelace.cards.energy.energy_sources_table.named_battery_discharged",
            { name }
          );
        }
        continue;
      }

      if (source.type !== "grid") {
        continue;
      }

      const gridSource = source as GridSourceTypeEnergyPreference;
      if (gridSource.stat_energy_from) {
        if (statIds.from_grid) {
          statIds.from_grid.push(gridSource.stat_energy_from);
        } else {
          statIds.from_grid = [gridSource.stat_energy_from];
        }
        if (gridSource.name) {
          statLabels.from_grid[gridSource.stat_energy_from] =
            gridSource.stat_energy_to
              ? this._i18n.localize(
                  "ui.panel.lovelace.cards.energy.energy_usage_graph.named_grid_consumed",
                  { name: gridSource.name }
                )
              : gridSource.name;
        }
      }
      if (gridSource.stat_energy_to) {
        if (statIds.to_grid) {
          statIds.to_grid.push(gridSource.stat_energy_to);
        } else {
          statIds.to_grid = [gridSource.stat_energy_to];
        }
        if (gridSource.name) {
          statLabels.to_grid[gridSource.stat_energy_to] =
            gridSource.stat_energy_from
              ? this._i18n.localize(
                  "ui.panel.lovelace.cards.energy.energy_usage_graph.named_grid_exported",
                  { name: gridSource.name }
                )
              : gridSource.name;
        }
      }
    }

    if (combineTypes.size) {
      const gridName = this._i18n.localize(
        "ui.panel.lovelace.cards.energy.energy_distribution.grid"
      );
      const batteryName = this._i18n.localize(
        "ui.panel.lovelace.cards.energy.energy_distribution.battery"
      );
      const combinedLabels = {
        from_grid: statIds.to_grid
          ? this._i18n.localize(
              "ui.panel.lovelace.cards.energy.energy_usage_graph.named_grid_consumed",
              { name: gridName }
            )
          : gridName,
        to_grid: statIds.from_grid
          ? this._i18n.localize(
              "ui.panel.lovelace.cards.energy.energy_usage_graph.named_grid_exported",
              { name: gridName }
            )
          : gridName,
        to_battery: this._i18n.localize(
          "ui.panel.lovelace.cards.energy.energy_sources_table.named_battery_charged",
          { name: batteryName }
        ),
        from_battery: this._i18n.localize(
          "ui.panel.lovelace.cards.energy.energy_sources_table.named_battery_discharged",
          { name: batteryName }
        ),
      };
      Object.entries(combinedLabels).forEach(([key, label]) => {
        if (statIds[key] && combineTypes.has(key.split("_")[1])) {
          statLabels[key][statIds[key][0]] = label;
        }
      });
    }

    const computedStyles = getComputedStyle(this);

    const colorIndices: Record<string, Record<string, number>> = {};
    Object.keys(colorPropertyMap).forEach((key) => {
      colorIndices[key] = {};
      if (
        key === "used_grid" ||
        key === "used_solar" ||
        key === "used_battery"
      ) {
        return;
      }
      if (statIds[key]) {
        Object.values(statIds[key]).forEach((id, idx) => {
          colorIndices[key][id as string] = idx;
        });
      }
    });

    const typeLabels = {
      used_grid: this._i18n.localize(
        "ui.panel.lovelace.cards.energy.energy_usage_graph.combined_from_grid"
      ),
      used_solar: this._i18n.localize(
        "ui.panel.lovelace.cards.energy.energy_usage_graph.consumed_solar"
      ),
      used_battery: this._i18n.localize(
        "ui.panel.lovelace.cards.energy.energy_usage_graph.consumed_battery"
      ),
      used_home:
        energySourcesByType(energyData.prefs).home?.[0]?.name ||
        this._hassConfig.location_name,
    };

    this._start = energyData.start;
    this._end = energyData.end || endOfToday();

    this._compareStart = energyData.startCompare;
    this._compareEnd = energyData.endCompare;

    const { summedData, compareSummedData } = getSummedData(energyData);
    const { consumption, compareConsumption } = computeConsumptionData(
      summedData,
      compareSummedData
    );

    if (energyData.statsCompare) {
      datasets.push(
        ...this._processDataSet(
          energyData.statsCompare,
          energyData.statsMetadata,
          compareSummedData!,
          compareConsumption!,
          statIds,
          colorIndices,
          computedStyles,
          typeLabels,
          statLabels,
          batteryStatIds,
          trackY,
          combineTypes,
          true
        )
      );
    }

    // add empty dataset so compare bars are first
    // `stack: usage` so it doesn't take up space yet
    datasets.push({
      id: "compare-placeholder",
      type: "bar",
      stack: energyData.statsCompare ? "compare" : "usage",
      data: [],
      // @ts-expect-error
      order: 0,
    });

    datasets.push(
      ...this._processDataSet(
        energyData.stats,
        energyData.statsMetadata,
        summedData,
        consumption,
        statIds,
        colorIndices,
        computedStyles,
        typeLabels,
        statLabels,
        batteryStatIds,
        trackY,
        combineTypes,
        false
      )
    );

    // @ts-expect-error
    datasets.sort((a, b) => a.order - b.order);
    fillDataGapsAndRoundCaps(
      datasets,
      true,
      generateFillBuckets(
        datasets,
        this._start,
        this._end,
        getSuggestedPeriod(this._start, this._end)
      )
    );
    this._yAxisFractionDigits = computeYAxisFractionDigits(yMin, yMax, true);
    const temperatures = temperatureOverlaySeries(
      energyData,
      this._states,
      this._formatters.formatEntityName,
      "electricity",
      computedStyles
    );
    this._hasTemperature = temperatures.length > 0;
    this._chartData = [...datasets, ...temperatures];
    this._legendData = this._getLegendData(this._chartData);
    this._total = this._processTotal(consumption);
    this._totalCost = calculateGridNetCost(
      energySourcesByType(energyData.prefs).grid ?? [],
      energyData.info,
      energyData.stats
    );
  }

  private _getLegendData(
    datasets: (BarSeriesOption | LineSeriesOption)[]
  ): CustomLegendOption["data"] {
    // Each main series gets a legend item, and its matching compare
    // series (if any) is attached as a secondary id so toggling
    // the legend item shows/hides both at once.
    const compareIds = new Set(
      datasets
        .map((dataset) => dataset.id as string)
        .filter((id) => id?.startsWith("compare-"))
    );
    const idsWithData = new Set(
      datasets
        .filter((dataset) => (dataset.data as unknown[]).length)
        .map((dataset) => dataset.id as string)
    );
    return datasets
      .filter(
        (dataset) =>
          dataset.id &&
          !(dataset.id as string).startsWith("compare-") &&
          (idsWithData.has(dataset.id as string) ||
            idsWithData.has(`compare-${dataset.id}`))
      )
      .map((dataset) => {
        const id = dataset.id as string;
        const compareId = `compare-${id}`;
        return {
          id,
          secondaryIds: compareIds.has(compareId) ? [compareId] : [],
          name: dataset.name as string,
        };
      });
  }

  private _processTotal(consumption: EnergyConsumptionData) {
    return consumption.total.used_total > 0
      ? consumption.total.used_total
      : undefined;
  }

  private _processDataSet(
    statistics: Statistics,
    statisticsMetaData: Record<string, StatisticsMetaData>,
    summedData: EnergySumData,
    consumptionData: EnergyConsumptionData,
    statIdsByCat: {
      to_grid?: string[] | undefined;
      from_grid?: string[] | undefined;
      solar?: string[] | undefined;
      to_battery?: string[] | undefined;
      from_battery?: string[] | undefined;
    },
    colorIndices: Record<string, Record<string, number>>,
    computedStyles: CSSStyleDeclaration,
    typeLabels: {
      used_grid: string;
      used_solar: string;
      used_battery: string;
      used_home: string;
    },
    statLabels: {
      to_grid: Record<string, string>;
      from_grid: Record<string, string>;
      to_battery: Record<string, string>;
      from_battery: Record<string, string>;
    },
    batteryStatIds: BatteryStatIds,
    trackY: (v: number) => void,
    combineTypes: Set<string>,
    compare = false
  ) {
    const data: BarSeriesOption[] = [];

    const combinedData: {
      to_grid?: Record<string, Record<number, number>>;
      to_battery?: Record<string, Record<number, number>>;
      from_grid?: Record<string, Record<number, number>>;
      from_battery?: Record<string, Record<number, number>>;
      used_grid?: Record<string, Record<number, number>>;
      used_solar?: Record<string, Record<number, number>>;
      used_battery?: Record<string, Record<number, number>>;
      used_home?: Record<string, Record<number, number>>;
    } = {};

    Object.entries(statIdsByCat).forEach(([key, statIds]) => {
      if (
        !["to_grid", "from_grid", "to_battery", "from_battery"].includes(key)
      ) {
        return;
      }
      const sets: Record<string, Record<number, number>> = {};
      if (combineTypes.has(key.split("_")[1])) {
        // The first source carries the sum and the others stay as empty
        // series, so switching modes keeps the stack order.
        statIds!.forEach((id) => {
          sets[id] = {};
        });
        sumEnergyStatistics(
          statistics,
          batteryStatIds.combined[key] ?? statIds!
        ).forEach((stat) => {
          sets[statIds![0]][stat.start] = stat.change!;
        });
        combinedData[key] = sets;
        return;
      }
      statIds!.forEach((id) => {
        const summedIds = batteryStatIds.series[key]?.[id];
        if (summedIds) {
          sets[id] = {};
          sumEnergyStatistics(statistics, summedIds).forEach((stat) => {
            sets[id][stat.start] = stat.change!;
          });
          return;
        }
        const stats = statistics[id];
        if (!stats) {
          sets[id] = {};
          return;
        }

        const set = {};
        stats.forEach((stat) => {
          if (stat.change === null || stat.change === undefined) {
            return;
          }
          const val = stat.change;
          if (!(stat.start in set)) {
            set[stat.start] = val;
          }
        });
        sets[id] = set;
      });
      combinedData[key] = sets;
    });

    // Only add the solar consumption series when solar is configured,
    // otherwise the legend shows an empty solar entry for grid-only setups.
    // Combined used_grid and used_battery are fallbacks for periods that
    // can't be split per source; they stay as empty series when they have no
    // points, so the stack keeps its order.
    if (statIdsByCat.solar) {
      combinedData.used_solar = { used_solar: consumptionData.used_solar };
    }

    const measuredToHome = summedData.battery_to_home;
    if (combinedData.from_battery) {
      // Discharge that did not reach the home
      const batteryNotUsed: Record<number, number> = {};
      let bySource = combinedData.from_battery;
      let used = consumptionData.used_battery;
      if (measuredToHome && !combineTypes.has("battery")) {
        // Measured batteries have their own bars, only the rest is estimated
        bySource = Object.fromEntries(
          Object.entries(bySource).filter(
            ([id]) => !(id in batteryStatIds.series.from_battery)
          )
        );
        used = {};
        for (const start of summedData.timestamps) {
          used[start] =
            consumptionData.used_battery[start] -
            Math.max(measuredToHome[start] ?? 0, 0);
          batteryNotUsed[start] =
            (summedData.from_battery_totals?.[start] ?? 0) - used[start];
        }
      } else {
        for (const start of summedData.timestamps) {
          batteryNotUsed[start] =
            (summedData.from_battery?.[start] ?? 0) -
            consumptionData.used_battery[start];
        }
      }
      combinedData.used_battery = {
        used_battery: buildCombinedUsed(bySource, batteryNotUsed, used) ?? {},
      };
    }

    if (combinedData.from_grid && summedData.to_battery) {
      let gridNotUsed = consumptionData.grid_to_battery;
      if (measuredToHome) {
        // Measured flows can leave grid import that no estimate covers
        gridNotUsed = {};
        for (const start of summedData.timestamps) {
          gridNotUsed[start] =
            (summedData.from_grid?.[start] ?? 0) -
            consumptionData.used_grid[start];
        }
      }
      combinedData.used_grid = {
        used_grid:
          buildCombinedUsed(
            combinedData.from_grid,
            gridNotUsed,
            consumptionData.used_grid
          ) ?? {},
      };
    }

    if (summedData.home) {
      const used_home: Record<number, number> = {};
      for (const start of summedData.timestamps) {
        used_home[start] = Math.max(
          0,
          consumptionData.used_total[start] -
            consumptionData.used_grid[start] -
            consumptionData.used_solar[start] -
            consumptionData.used_battery[start]
        );
      }
      combinedData.used_home = { used_home };
    }

    const uniqueKeys = summedData.timestamps;

    // Only start timestamps available here, so center sub-daily bars from the
    // gap between the first two entries, clamped to the nominal period so
    // sparse or lone buckets stay centered on the same grid as dense data.
    const period = getSuggestedPeriod(this._start, this._end);
    const periodOffset = getPeriodMidpointOffset(
      period,
      uniqueKeys.length >= 2 ? uniqueKeys[1] - uniqueKeys[0] : undefined
    );

    const compareTransform = getCompareTransform(
      this._start,
      this._compareStart!
    );

    Object.entries(combinedData).forEach(([type, sources]) => {
      Object.entries(sources).forEach(([statId, source]) => {
        const points: BarSeriesOption["data"] = [];
        // Process chart data.
        for (const key of Object.keys(source).length ? uniqueKeys : []) {
          const value = source[key] || 0;
          const y =
            value && ["to_grid", "to_battery"].includes(type)
              ? -1 * value
              : value;
          const dataPoint: EnergyDataPoint = [key + periodOffset, y, key];
          if (compare) {
            dataPoint[0] =
              compareTransform(new Date(key)).getTime() + periodOffset;
          }
          points.push(dataPoint);
          trackY(y);
        }

        data.push({
          id: `${compare ? "compare-" : ""}${statId}-${type}`,
          type: "bar",
          cursor: "default",
          name:
            type in typeLabels
              ? typeLabels[type]
              : statLabels[type]?.[statId] ||
                getStatisticLabel(
                  this._states,
                  this._formatters.formatEntityName,
                  statId,
                  statisticsMetaData[statId]
                ),
          // @ts-expect-error
          order: stackOrder[type] ?? Object.keys(combinedData).length,
          barMaxWidth: 50,
          itemStyle: {
            borderColor: getEnergyColor(
              computedStyles,
              this._ui.themes.darkMode,
              false,
              compare,
              colorPropertyMap[type],
              colorIndices[type]?.[statId]
            ),
          },
          color: getEnergyColor(
            computedStyles,
            this._ui.themes.darkMode,
            true,
            compare,
            colorPropertyMap[type],
            colorIndices[type]?.[statId]
          ),
          stack: compare ? "compare" : "usage",
          data: points,
        });
      });
    });
    return data;
  }

  static styles = css`
    ha-card {
      height: 100%;
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 0;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--ha-space-2);
    }
    .content {
      padding: 16px;
    }
    .has-header {
      padding-top: 0;
    }
    .no-data {
      position: absolute;
      height: 100%;
      top: 0;
      left: 0;
      right: 0;
      display: flex;
      justify-content: center;
      align-items: center;
      padding: 20%;
      margin-left: 32px;
      margin-inline-start: 32px;
      margin-inline-end: initial;
      box-sizing: border-box;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-energy-usage-graph-card": HuiEnergyUsageGraphCard;
  }
}
