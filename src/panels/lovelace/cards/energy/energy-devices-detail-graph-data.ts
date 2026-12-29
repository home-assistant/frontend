import type { BarSeriesOption } from "echarts/charts";
import type { CallbackDataParams } from "echarts/types/dist/shared";
import type { EntityStatesLookup } from "../../../../common/entity/entity_state_lookup";
import { getEntityState } from "../../../../common/entity/entity_state_lookup";
import { getGraphColorByIndex } from "../../../../common/color/colors";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { computeYAxisFractionDigits } from "../../../../components/chart/y-axis-fraction-digits";
import type { CustomLegendOption } from "../../../../components/chart/ha-chart-base";
import type {
  DeviceConsumptionEnergyPreference,
  EnergyResourceType,
  EnergyData,
} from "../../../../data/energy";
import {
  computeConsumptionData,
  computeEnergyDeviceLabels,
  energySourcesByType,
  getSuggestedPeriod,
  getSummedData,
} from "../../../../data/energy";
import type { Statistics } from "../../../../data/recorder";
import {
  calculateStatisticSumGrowth,
  isExternalStatistic,
} from "../../../../data/recorder";
import type { HaECOption } from "../../../../resources/echarts/echarts";
import type { HomeAssistantFormatters } from "../../../../types";
import type { EnergyCardDevicesDetailGraphConfig } from "../types";
import {
  computeStatMidpoint,
  type EnergyDataPoint,
  fillDataGapsAndRoundCaps,
  formatSeriesTotal,
  generateFillBuckets,
  getCompareTransform,
  getPeriodMidpointOffset,
  splitUntrackedConsumption,
} from "./common/energy-chart-options";
import { getEnergyColor } from "./common/color";
import type { FrontendLocaleData } from "../../../../data/translation";
import { getResourceDevices } from "../../../../data/energy-resources";

const UNIT = "kWh";

// Match the six divisions of the time axis to the hourly energy buckets.
const HOUR = 60 * 60 * 1000;
const SPLIT_NUMBER = 6;

export function getDeviceZoomOptions(
  resource: EnergyResourceType,
  start: Date,
  end: Date,
  axis: HaECOption["xAxis"]
): HaECOption {
  if (
    resource !== "electricity" ||
    getSuggestedPeriod(start, end) !== "hour" ||
    !axis ||
    Array.isArray(axis) ||
    axis.type !== "time" ||
    !(axis.min instanceof Date) ||
    !(axis.max instanceof Date)
  ) {
    return {};
  }

  // Use the displayed extent, including the last bar's midpoint and any
  // extension for the comparison period.
  const span = axis.max.getTime() - axis.min.getTime();
  return {
    xAxis: { ...axis, minInterval: HOUR, splitNumber: SPLIT_NUMBER },
    minZoomSpan:
      span > 0 ? Math.min(100, (100 * SPLIT_NUMBER * HOUR) / span) : 100,
  };
}

export interface EnergyDevicesDetailGraphDataParams {
  /** Which devices to show and what to measure them against. */
  resource?: EnergyResourceType;
  localize: LocalizeFunc;
  locale: FrontendLocaleData;
  states: EntityStatesLookup;
  formatEntityName: HomeAssistantFormatters["formatEntityName"];
  darkMode: boolean;
  energyData: EnergyData;
  config: EnergyCardDevicesDetailGraphConfig;
  computedStyles: CSSStyleDeclaration;
  now: Date;
  /**
   * Numeric suffix appended to the untracked dataset's series id so it always
   * sorts after the device datasets. The original card sourced this from a
   * fresh `Date.now()` read (distinct from `now`, which is `endOfToday()`);
   * it is injected here to keep the transform pure and deterministic.
   */
  untrackedOrder: number;
}

export interface EnergyDevicesDetailGraphData {
  chartData: BarSeriesOption[];
  yAxisFractionDigits: number;
  legendData: CustomLegendOption["data"];
  unit: string;
  start: Date;
  end: Date;
  compareStart?: Date;
  compareEnd?: Date;
}

const getStatIdFromId = (id: string): string =>
  id
    .replace(/^compare-/, "") // Remove compare- prefix
    .replace(/-\d+$/, ""); // Remove numeric suffix

interface ProcessContext {
  localize: LocalizeFunc;
  darkMode: boolean;
  config: EnergyCardDevicesDetailGraphConfig;
  start: Date;
  end: Date;
  compareStart?: Date;
  untrackedOrder: number;
  deviceLabels: Record<string, string>;
}

function processDataSet(
  ctx: ProcessContext,
  computedStyle: CSSStyleDeclaration,
  statistics: Statistics,
  devices: DeviceConsumptionEnergyPreference[],
  sorted_devices: string[],
  childMap: Record<string, string[]>,
  trackY: (v: number) => void,
  compare = false
) {
  const data: BarSeriesOption[] = [];
  const compareTransform = getCompareTransform(ctx.start, ctx.compareStart!);
  const period = getSuggestedPeriod(ctx.start, ctx.end);

  // Lazily memoize a start -> change lookup per child stat so the per-point
  // child summation is O(1) instead of a linear `.find` scan. Mirrors the
  // original `cStats.find((s) => s.start === start)?.change` first-match
  // semantics (only the first entry for a given start is kept).
  const childStartChange = new Map<
    string,
    Map<number, number | null | undefined>
  >();
  const getChildStartChange = (
    childId: string
  ): Map<number, number | null | undefined> => {
    let byStart = childStartChange.get(childId);
    if (byStart === undefined) {
      byStart = new Map<number, number | null | undefined>();
      const cStats = statistics[childId];
      if (cStats) {
        for (const cStat of cStats) {
          if (!byStart.has(cStat.start)) {
            byStart.set(cStat.start, cStat.change);
          }
        }
      }
      childStartChange.set(childId, byStart);
    }
    return byStart;
  };

  devices.forEach((source, idx) => {
    const order = sorted_devices.indexOf(source.stat_consumption);
    if (ctx.config.max_devices && order >= ctx.config.max_devices) {
      // eslint-disable-next-line no-console
      console.warn(
        `Max devices exceeded for ${source.name} (${order} >= ${ctx.config.max_devices})`
      );
      return;
    }
    const color = getGraphColorByIndex(idx, computedStyle);

    let prevStart: number | null = null;

    const consumptionData: BarSeriesOption["data"] = [];

    // Process device consumption data.
    if (source.stat_consumption in statistics) {
      const stats = statistics[source.stat_consumption];
      const children = childMap[source.stat_consumption] || [];

      for (const point of stats) {
        if (
          point.change === null ||
          point.change === undefined ||
          point.change === 0
        ) {
          continue;
        }
        if (prevStart === point.start) {
          continue;
        }
        let sumChildren = 0;
        children.forEach((c) => {
          sumChildren += getChildStartChange(c).get(point.start) || 0;
        });

        const y = Math.max(point.change - sumChildren, 0);
        const dataPoint: EnergyDataPoint = [
          computeStatMidpoint(
            point.start,
            point.end,
            period,
            compare ? compareTransform : undefined
          ),
          y,
          point.start,
        ];
        consumptionData.push(dataPoint);
        trackY(y);
        prevStart = point.start;
      }
    }

    const name =
      ctx.deviceLabels[source.stat_consumption] +
      (source.stat_consumption in childMap
        ? ` (${ctx.localize("ui.panel.lovelace.cards.energy.energy_devices_detail_graph.untracked")})`
        : "");

    data.push({
      type: "bar",
      cursor: "default",
      // add order to id, otherwise echarts refuses to reorder them
      id: compare
        ? `compare-${source.stat_consumption}-${order}`
        : `${source.stat_consumption}-${order}`,
      name,
      itemStyle: {
        borderColor: compare ? color + "7F" : color,
      },
      barMaxWidth: 50,
      color: compare ? color + "32" : color + "7F",
      data: consumptionData,
      stack: compare ? "devicesCompare" : "devices",
    });
  });
  // Index built series by their stat id (first match wins, matching the
  // original `data.find`) so the reorder is a single map lookup per device
  // instead of an O(devices^2) scan with a regex per comparison.
  const byStatId = new Map<string, BarSeriesOption>();
  for (const d of data) {
    const statId = getStatIdFromId(d.id as string);
    if (!byStatId.has(statId)) {
      byStatId.set(statId, d);
    }
  }
  return sorted_devices.map((device) => byStatId.get(device)!).filter(Boolean);
}

function processUntracked(
  ctx: ProcessContext,
  computedStyle: CSSStyleDeclaration,
  processedData,
  consumptionData,
  trackY: (v: number) => void,
  compare: boolean
): { dataset: BarSeriesOption; negativeDataset: BarSeriesOption } {
  const totalDeviceConsumption: Record<number, number> = {};

  processedData.forEach((device) => {
    device.data.forEach((datapoint) => {
      totalDeviceConsumption[datapoint[2]] =
        (totalDeviceConsumption[datapoint[2]] || 0) + datapoint[1];
    });
  });
  const compareTransform = getCompareTransform(ctx.start, ctx.compareStart!);
  const period = getSuggestedPeriod(ctx.start, ctx.end);

  // Split untracked into its positive part (genuine untracked consumption) and
  // its negative part (tracked devices over-reporting relative to the meter).
  // The negative part becomes a separate, toggleable series.
  const { positive, negative } = splitUntrackedConsumption(
    consumptionData.used_total,
    totalDeviceConsumption
  );

  const untrackedConsumption: BarSeriesOption["data"] = [];
  const negativeUntracked: BarSeriesOption["data"] = [];
  const sortedTimes = Object.keys(consumptionData.used_total).sort(
    (a, b) => Number(a) - Number(b)
  );
  // Only start timestamps available here, so center sub-daily bars from the
  // gap between the first two entries, clamped to the nominal period so
  // sparse or lone buckets stay centered on the same grid as the device bars.
  const periodOffset = getPeriodMidpointOffset(
    period,
    sortedTimes.length >= 2
      ? Number(sortedTimes[1]) - Number(sortedTimes[0])
      : undefined
  );
  sortedTimes.forEach((time) => {
    const ts = Number(time);
    const x = compare
      ? compareTransform(new Date(ts)).getTime() + periodOffset
      : ts + periodOffset;
    untrackedConsumption.push([x, positive[ts], ts]);
    trackY(positive[ts]);
    if (ts in negative) {
      negativeUntracked.push([x, negative[ts], ts]);
      trackY(negative[ts]);
    }
  });
  // random id to always add untracked at the end
  const order = ctx.untrackedOrder;
  const stack = compare ? "devicesCompare" : "devices";
  // The positive untracked and negative ("over-reported") series share styling
  // and stack, differing only by id, name and data.
  const makeDataset = (
    id: string,
    name: string,
    data: BarSeriesOption["data"]
  ): BarSeriesOption => ({
    type: "bar",
    cursor: "default",
    id,
    name,
    itemStyle: {
      borderColor: getEnergyColor(
        computedStyle,
        ctx.darkMode,
        false,
        compare,
        "--history-unknown-color"
      ),
    },
    barMaxWidth: 50,
    color: getEnergyColor(
      computedStyle,
      ctx.darkMode,
      true,
      compare,
      "--history-unknown-color"
    ),
    data,
    stack,
  });
  const dataset = makeDataset(
    compare ? `compare-untracked-${order}` : `untracked-${order}`,
    ctx.localize(
      "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.untracked_consumption"
    ),
    untrackedConsumption
  );
  // Only added by the caller when it has data.
  const negativeDataset = makeDataset(
    compare
      ? `compare-untracked-negative-${order}`
      : `untracked-negative-${order}`,
    ctx.localize(
      "ui.panel.lovelace.cards.energy.energy_devices_detail_graph.over_reported_consumption"
    ),
    negativeUntracked
  );
  return { dataset, negativeDataset };
}

// Legend item for an untracked series (positive or negative): not tied to an
// entity, so the label isn't clickable, and paired with its compare series.
const untrackedLegendItem = (
  dataset: BarSeriesOption,
  locale: FrontendLocaleData,
  unit: string
): NonNullable<CustomLegendOption["data"]>[number] => ({
  id: dataset.id as string,
  secondaryIds: [`compare-${dataset.id}`],
  name: dataset.name as string,
  value: formatSeriesTotal(dataset, locale, unit),
  itemStyle: {
    color: dataset.color as string,
    borderColor: dataset.itemStyle?.borderColor as string,
  },
  noLabelClick: true,
});

// Counterpart of computeConsumptionData for gas: the devices are measured
// against what their sources used per period.
const computeSourceConsumption = (
  sources: { stat_energy_from: string }[],
  stats: Statistics,
  compareStats?: Statistics
) => {
  const usedTotal = (s: Statistics) => {
    const used_total: Record<number, number> = {};
    sources.forEach((source) =>
      s[source.stat_energy_from]?.forEach((point) => {
        if (point.change != null) {
          used_total[point.start] =
            (used_total[point.start] ?? 0) + point.change;
        }
      })
    );
    return { used_total };
  };
  return {
    consumption: usedTotal(stats),
    compareConsumption: compareStats && usedTotal(compareStats),
  };
};

/**
 * Transforms an `EnergyData` collection update into the ECharts bar series and
 * derived chart state for `hui-energy-devices-detail-graph-card`. Pure data
 * processing: all environment inputs (current time via `now`, theme style,
 * localize, entity states and names, config) are injected so the transform is
 * deterministic and benchmarkable.
 */
export function generateEnergyDevicesDetailGraphData(
  params: EnergyDevicesDetailGraphDataParams
): EnergyDevicesDetailGraphData {
  const {
    resource = "electricity",
    localize,
    locale,
    states,
    formatEntityName,
    darkMode,
    energyData,
    config,
    computedStyles,
    now,
    untrackedOrder,
  } = params;

  const start = energyData.start;
  const end = energyData.end || now;

  const compareStart = energyData.startCompare;
  const compareEnd = energyData.endCompare;

  const data = energyData.stats;
  const compareData = energyData.statsCompare;

  const isElectricity = resource === "electricity";
  const devices = getResourceDevices(energyData.prefs, resource);
  const unit = energyData.units[resource] ?? UNIT;

  const ctx: ProcessContext = {
    localize,
    darkMode,
    config,
    start,
    end,
    compareStart,
    untrackedOrder,
    deviceLabels: computeEnergyDeviceLabels(
      states,
      formatEntityName,
      devices,
      energyData.statsMetadata
    ),
  };

  const childMap: Record<string, string[]> = {};
  devices.forEach((d) => {
    if (d.included_in_stat) {
      childMap[d.included_in_stat] = childMap[d.included_in_stat] || [];
      childMap[d.included_in_stat].push(d.stat_consumption);
    }
  });

  const growthValues = {};
  devices.forEach((device) => {
    const value =
      device.stat_consumption in data
        ? calculateStatisticSumGrowth(data[device.stat_consumption]) || 0
        : 0;

    growthValues[device.stat_consumption] = value;
  });
  const growthValuesExChildren = {};
  devices.forEach((device) => {
    growthValuesExChildren[device.stat_consumption] = (
      childMap[device.stat_consumption] || []
    ).reduce(
      (acc, child) => acc - growthValues[child],
      growthValues[device.stat_consumption]
    );
  });

  const sorted_devices = devices.map((device) => device.stat_consumption);
  sorted_devices.sort(
    (a, b) => growthValuesExChildren[b] - growthValuesExChildren[a]
  );

  const datasets: BarSeriesOption[] = [];

  let yMin = Infinity;
  let yMax = -Infinity;
  const trackY = (v: number) => {
    if (v < yMin) yMin = v;
    if (v > yMax) yMax = v;
  };

  const { summedData, compareSummedData } = getSummedData(energyData);

  const sources = isElectricity
    ? []
    : (energySourcesByType(energyData.prefs)[resource] ?? []);

  const showUntracked = isElectricity
    ? "from_grid" in summedData ||
      "solar" in summedData ||
      "from_battery" in summedData ||
      "home" in summedData
    : sources.length > 0;

  const {
    consumption: consumptionData,
    compareConsumption: consumptionCompareData,
  } = showUntracked
    ? isElectricity
      ? computeConsumptionData(summedData, compareSummedData)
      : computeSourceConsumption(sources, data, compareData)
    : { consumption: undefined, compareConsumption: undefined };

  let compareNegativeDataset: BarSeriesOption | undefined;
  if (compareData) {
    const processedCompareData = processDataSet(
      ctx,
      computedStyles,
      compareData,
      devices,
      sorted_devices,
      childMap,
      trackY,
      true
    );

    datasets.push(...processedCompareData);

    if (showUntracked) {
      const { dataset: untrackedCompareData, negativeDataset } =
        processUntracked(
          ctx,
          computedStyles,
          processedCompareData,
          consumptionCompareData,
          trackY,
          true
        );
      datasets.push(untrackedCompareData);
      compareNegativeDataset = negativeDataset;
      // Keep the compare negative series grouped with the other compare series
      // (before the placeholder), mirroring the positive untracked placement.
      if (negativeDataset.data?.length) {
        datasets.push(negativeDataset);
      }
    }
  }

  // add empty dataset so compare bars are first
  // `stack: devices` so it doesn't take up space yet
  datasets.push({
    id: "compare-placeholder",
    type: "bar",
    stack: energyData.statsCompare ? "devicesCompare" : "devices",
    data: [],
  });

  const processedData = processDataSet(
    ctx,
    computedStyles,
    data,
    devices,
    sorted_devices,
    childMap,
    trackY
  );

  datasets.push(...processedData);
  const legendData: CustomLegendOption["data"] = processedData.map((d) => {
    const statId = getStatIdFromId(d.id as string);
    return {
      id: d.id as string,
      secondaryIds: [`compare-${d.id}`],
      name: d.name as string,
      value: formatSeriesTotal(d, locale, unit),
      itemStyle: {
        color: d.color as string,
        borderColor: d.itemStyle?.borderColor as string,
      },
      noLabelClick:
        isExternalStatistic(statId) || !getEntityState(states, statId),
    };
  });

  if (showUntracked) {
    const { dataset: untrackedData, negativeDataset } = processUntracked(
      ctx,
      computedStyles,
      processedData,
      consumptionData,
      trackY,
      false
    );
    datasets.push(untrackedData);
    legendData.push(untrackedLegendItem(untrackedData, locale, unit));

    // Only surface the negative untracked series (and its legend item) when
    // either the main or compare period actually has negative values, so users
    // with clean data don't get extra chart clutter. The compare series is
    // pushed in the compare block above to keep series order consistent.
    const hasNegative = !!negativeDataset.data?.length;
    const hasCompareNegative = !!compareNegativeDataset?.data?.length;
    if (hasNegative) {
      datasets.push(negativeDataset);
    }
    if (hasNegative || hasCompareNegative) {
      legendData.push(untrackedLegendItem(negativeDataset, locale, unit));
    }
  }

  fillDataGapsAndRoundCaps(
    datasets,
    true,
    generateFillBuckets(datasets, start, end, getSuggestedPeriod(start, end))
  );
  const yAxisFractionDigits = computeYAxisFractionDigits(yMin, yMax, true);

  return {
    chartData: datasets,
    yAxisFractionDigits,
    legendData,
    unit,
    start,
    end,
    compareStart,
    compareEnd,
  };
}

const limitPeriodTooltipParams = (
  params: CallbackDataParams[],
  maxRows: number,
  otherName: (count: number) => string,
  otherId: string
): CallbackDataParams[] => {
  const devices: CallbackDataParams[] = [];
  const rest: CallbackDataParams[] = [];
  for (const param of params) {
    const y = (param.value as number[] | undefined)?.[1];
    // The tooltip formatter hides values that round to 0 at 3 decimals
    if (
      (y ?? 0) >= 0.0005 &&
      !/^(compare-)?untracked-/.test(param.seriesId ?? "")
    ) {
      devices.push(param);
    } else {
      rest.push(param);
    }
  }
  devices.sort((a, b) => (b.value as number[])[1] - (a.value as number[])[1]);
  if (devices.length < maxRows + 2) {
    return [...devices, ...rest];
  }
  const folded = devices.slice(maxRows);
  const [x, , originalStart] = folded[0].value as number[];
  const other: CallbackDataParams = {
    ...folded[0],
    seriesId: otherId,
    seriesName: otherName(folded.length),
    color: "transparent",
    value: [
      x,
      folded.reduce((sum, p) => sum + (p.value as number[])[1], 0),
      originalStart,
    ],
  };
  return [...devices.slice(0, maxRows), other, ...rest];
};

/**
 * Sorts the device rows of each period largest first and folds all but the
 * largest `maxRows` into one row. Untracked rows are never folded.
 */
export const limitTooltipParams = (
  params: CallbackDataParams[],
  maxRows: number,
  otherName: (count: number) => string
): CallbackDataParams[] => {
  const isCompare = (p: CallbackDataParams) =>
    p.seriesId?.startsWith("compare-");
  return [
    ...limitPeriodTooltipParams(
      params.filter((p) => !isCompare(p)),
      maxRows,
      otherName,
      "other-devices"
    ),
    ...limitPeriodTooltipParams(
      params.filter(isCompare),
      maxRows,
      otherName,
      "compare-other-devices"
    ),
  ];
};

export { getStatIdFromId, UNIT };
