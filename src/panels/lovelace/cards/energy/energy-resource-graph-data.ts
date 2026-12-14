import type { BarSeriesOption } from "echarts/charts";
import type { HassEntityStates } from "home-assistant-js-websocket";
import { computeYAxisFractionDigits } from "../../../../components/chart/y-axis-fraction-digits";
import { fillDataGapsAndRoundCaps } from "../../../../components/chart/round-caps";
import type {
  EnergyData,
  MeteredResourceType,
  MeterSourceTypeEnergyPreference,
} from "../../../../data/energy";
import {
  calculateResourceCost,
  getSuggestedPeriod,
} from "../../../../data/energy";
import {
  ENERGY_RESOURCE_MAP,
  getResourceSources,
} from "../../../../data/energy-resources";
import type { Statistics, StatisticsMetaData } from "../../../../data/recorder";
import { getStatisticLabel } from "../../../../data/recorder";
import type { HomeAssistant } from "../../../../types";
import { getEnergyColor } from "./common/color";
import { getStatsDisplayPrecision } from "./common/display-precision";
import { sumEnergyStatistics } from "./common/sum-statistics";
import {
  type EnergyDataPoint,
  generateFillBuckets,
  getCompareTransform,
} from "./common/energy-chart-options";

export interface EnergyResourceGraphDataParams {
  resource: MeteredResourceType;
  states: HassEntityStates;
  formatEntityName: HomeAssistant["formatEntityName"];
  darkMode: boolean;
  energyData: EnergyData;
  computedStyles: CSSStyleDeclaration;
  /** Current time, injected so the transform is deterministic. */
  now: Date;
  /** Sums all sources into one series with this name. */
  combinedName?: string;
  /** Units of the source entities, by statistic id */
  entityUnits?: Record<string, string | undefined>;
  /** Display precisions of the source entities, by statistic id */
  displayPrecisions?: Record<string, number | undefined>;
}

type ResourceChartSource = Pick<
  MeterSourceTypeEnergyPreference,
  "stat_energy_from" | "name"
>;

export interface EnergyResourceGraphData {
  chartData: BarSeriesOption[];
  start: Date;
  end: Date;
  compareStart?: Date;
  compareEnd?: Date;
  unit?: string;
  total?: number;
  totalCost?: number;
  /** Display precision of the sources shown in their own unit */
  displayPrecision?: number;
  yAxisFractionDigits: number;
}

/**
 * Transforms an energy collection update (`EnergyData` + config + environment)
 * into the usage graph card's chart series and derived state. Pure data
 * processing: every environment read (current time, theme style, entity
 * states and names) is injected so the transform is deterministic and
 * benchmarkable.
 */
export function generateEnergyResourceGraphData(
  params: EnergyResourceGraphDataParams
): EnergyResourceGraphData {
  const { resource, energyData, computedStyles, now, combinedName } = params;

  const start = energyData.start;
  const end = energyData.end || now;

  const compareStart = energyData.startCompare;
  const compareEnd = energyData.endCompare;

  const sources = getResourceSources(energyData.prefs, resource);

  const combine = combinedName !== undefined && sources.length > 1;
  const statIds = sources.map((source) => source.stat_energy_from);
  const chartSources: ResourceChartSource[] = combine
    ? [{ stat_energy_from: resource, name: combinedName }]
    : sources;
  const chartStats = (statistics: Statistics): Statistics =>
    combine
      ? { [resource]: sumEnergyStatistics(statistics, statIds) }
      : statistics;

  const unit = energyData.units[resource];

  const datasets: BarSeriesOption[] = [];

  let yMin = Infinity;
  let yMax = -Infinity;
  const trackY = (v: number) => {
    if (v < yMin) yMin = v;
    if (v > yMax) yMax = v;
  };

  // `compareTransform` and `period` depend only on start/end/compareStart,
  // which are identical for both the compare and main passes. Compute them
  // once here instead of recomputing (and re-allocating the transform
  // closure) inside each processDataSet call.
  const compareTransform = getCompareTransform(start, compareStart!);
  const period = getSuggestedPeriod(start, end);

  if (energyData.statsCompare) {
    datasets.push(
      ...processDataSet(
        params,
        compareTransform,
        period,
        chartStats(energyData.statsCompare),
        energyData.statsMetadata,
        chartSources,
        computedStyles,
        trackY,
        true
      )
    );
  } else {
    // add empty dataset so compare bars are first
    // Use the resource stack so it doesn't take up space yet
    const firstId = chartSources[0]?.stat_energy_from ?? "placeholder";
    datasets.push({
      id: "compare-" + firstId,
      type: "bar",
      stack: resource,
      data: [],
    });
  }

  datasets.push(
    ...processDataSet(
      params,
      compareTransform,
      period,
      chartStats(energyData.stats),
      energyData.statsMetadata,
      chartSources,
      computedStyles,
      trackY
    )
  );

  fillDataGapsAndRoundCaps(
    datasets,
    true,
    generateFillBuckets(datasets, start, end, period)
  );
  const yAxisFractionDigits = computeYAxisFractionDigits(yMin, yMax, true);
  const chartData = datasets;
  const total = processTotal(energyData.stats, sources);
  const totalCost = calculateResourceCost(
    resource,
    energyData.prefs,
    energyData.info,
    energyData.stats
  );
  const displayPrecision = getStatsDisplayPrecision(
    statIds,
    unit,
    params.entityUnits,
    params.displayPrecisions
  );

  return {
    chartData,
    start,
    end,
    compareStart,
    compareEnd,
    unit,
    total,
    totalCost,
    displayPrecision,
    yAxisFractionDigits,
  };
}

function processTotal(
  statistics: Statistics,
  sources: MeterSourceTypeEnergyPreference[]
) {
  return sources.reduce(
    (sum, source) =>
      sum +
      (source.stat_energy_from in statistics
        ? statistics[source.stat_energy_from].reduce(
            (acc, curr) => acc + (curr.change || 0),
            0
          )
        : 0),
    0
  );
}

function processDataSet(
  {
    resource,
    states,
    formatEntityName,
    darkMode,
  }: EnergyResourceGraphDataParams,
  compareTransform: (ts: Date) => Date,
  period: ReturnType<typeof getSuggestedPeriod>,
  statistics: Statistics,
  statisticsMetaData: Record<string, StatisticsMetaData>,
  sources: ResourceChartSource[],
  computedStyles: CSSStyleDeclaration,
  trackY: (v: number) => void,
  compare = false
) {
  const data: BarSeriesOption[] = [];

  // `center` (sub-daily midpoint) and the active compare transform depend only
  // on the call-level `period`/`compare` args, so they are loop-invariant.
  // Hoist them once and inline computeStatMidpoint below, choosing the branch
  // from these two booleans, to avoid a per-point function call, a per-point
  // `center` recompute and a per-point `compare ? … : undefined` ternary in the
  // hottest loop. The arithmetic and addition order are kept identical so the
  // resulting timestamps are bit-identical to computeStatMidpoint.
  const center = period === "hour" || period === "5minute";
  const transform = compare ? compareTransform : undefined;

  const { colorVar } = ENERGY_RESOURCE_MAP[resource];

  sources.forEach((source, idx) => {
    const statId = source.stat_energy_from;
    let prevStart: number | null = null;

    const consumptionData: BarSeriesOption["data"] = [];

    if (statId in statistics) {
      const stats = statistics[statId];
      for (const point of stats) {
        const change = point.change;
        if (change === null || change === undefined || change === 0) {
          continue;
        }
        const pointStart = point.start;
        if (prevStart === pointStart) {
          continue;
        }
        let midpoint: number;
        if (center) {
          midpoint = transform
            ? (transform(new Date(pointStart)).getTime() +
                transform(new Date(point.end)).getTime()) /
              2
            : (pointStart + point.end) / 2;
        } else {
          midpoint = transform
            ? transform(new Date(pointStart)).getTime()
            : pointStart;
        }
        const dataPoint: EnergyDataPoint = [midpoint, change, pointStart];
        consumptionData.push(dataPoint);
        trackY(change);
        prevStart = pointStart;
      }
    }

    data.push({
      type: "bar",
      cursor: "default",
      id: compare ? "compare-" + statId : statId,
      name:
        source.name ||
        getStatisticLabel(
          states,
          formatEntityName,
          statId,
          statisticsMetaData[statId]
        ),
      barMaxWidth: 50,
      itemStyle: {
        borderColor: getEnergyColor(
          computedStyles,
          darkMode,
          false,
          compare,
          colorVar,
          idx
        ),
      },
      color: getEnergyColor(
        computedStyles,
        darkMode,
        true,
        compare,
        colorVar,
        idx
      ),
      data: consumptionData,
      stack: compare ? `compare-${resource}` : resource,
    });
  });
  return data;
}
