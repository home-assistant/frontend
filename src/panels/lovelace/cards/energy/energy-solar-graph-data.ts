import type { BarSeriesOption, LineSeriesOption } from "echarts/charts";
import type { EntityStatesLookup } from "../../../../common/entity/entity_state_lookup";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { computeYAxisFractionDigits } from "../../../../components/chart/y-axis-fraction-digits";
import type {
  EnergyData,
  EnergySolarForecasts,
  SolarSourceTypeEnergyPreference,
} from "../../../../data/energy";
import { getSuggestedPeriod, isSolarSource } from "../../../../data/energy";
import type { Statistics, StatisticsMetaData } from "../../../../data/recorder";
import { getStatisticLabel } from "../../../../data/recorder";
import type { HomeAssistant } from "../../../../types";
import { getEnergyColor } from "./common/color";
import { sumEnergyStatistics } from "./common/sum-statistics";
import {
  type EnergyDataPoint,
  fillDataGapsAndRoundCaps,
  generateFillBuckets,
  getCompareTransform,
  getPeriodMidpointOffset,
} from "./common/energy-chart-options";

export interface EnergySolarGraphDataParams {
  localize: LocalizeFunc;
  states: EntityStatesLookup;
  formatEntityName: HomeAssistant["formatEntityName"];
  darkMode: boolean;
  energyData: EnergyData;
  /**
   * Solar forecasts resolved by the caller (the async fetch stays in the
   * component); `undefined` when no forecast data is available.
   */
  forecasts: EnergySolarForecasts | undefined;
  computedStyles: CSSStyleDeclaration;
  /** Fallback for `energyData.end` (the component uses `endOfToday()`). */
  now: Date;
  combineSources?: boolean;
}

export interface EnergySolarGraphData {
  chartData: (BarSeriesOption | LineSeriesOption)[];
  total: number;
  start: Date;
  end: Date;
  compareStart?: Date;
  compareEnd?: Date;
  yAxisFractionDigits: number;
}

/**
 * Transforms an `EnergyData` collection update into the ECharts series and
 * derived state for `hui-energy-solar-graph-card`. Pure data processing: all
 * environment inputs (current time, theme style, localize, entity states and
 * names, resolved forecasts) are injected so the transform is deterministic
 * and benchmarkable.
 */
export function generateEnergySolarGraphData(
  params: EnergySolarGraphDataParams
): EnergySolarGraphData {
  const { energyData, forecasts, computedStyles, now } = params;

  const start = energyData.start;
  const end = energyData.end || now;

  const compareStart = energyData.startCompare;
  const compareEnd = energyData.endCompare;

  const configuredSources: SolarSourceTypeEnergyPreference[] =
    energyData.prefs.sources.filter(
      isSolarSource
    ) as SolarSourceTypeEnergyPreference[];

  const { solarSources, stats, statsCompare } =
    params.combineSources && configuredSources.length > 1
      ? combineSolarSources(params, configuredSources)
      : {
          solarSources: configuredSources,
          stats: energyData.stats,
          statsCompare: energyData.statsCompare,
        };

  // Both processDataSet calls below receive identical start/end/compareStart,
  // so the compare transform and the suggested period are loop-invariant across
  // them; compute each once instead of rebuilding the date-fns-heavy values per
  // call.
  const compareTransform = getCompareTransform(start, compareStart!);
  const period = getSuggestedPeriod(start, end);

  const datasets: (BarSeriesOption | LineSeriesOption)[] = [];

  let yMin = Infinity;
  let yMax = -Infinity;
  const trackY = (v: number) => {
    if (v < yMin) yMin = v;
    if (v > yMax) yMax = v;
  };

  if (statsCompare) {
    datasets.push(
      ...processDataSet(
        params,
        compareTransform,
        period,
        statsCompare,
        energyData.statsMetadata,
        solarSources,
        computedStyles,
        trackY,
        true
      )
    );
  } else {
    // add empty dataset so compare bars are first
    // `stack: solar` so it doesn't take up space yet
    const firstId = solarSources[0]?.stat_energy_from ?? "placeholder";
    datasets.push({
      id: "compare-" + firstId,
      type: "bar",
      stack: "solar",
      data: [],
    });
  }

  datasets.push(
    ...processDataSet(
      params,
      compareTransform,
      period,
      stats,
      energyData.statsMetadata,
      solarSources,
      computedStyles,
      trackY
    )
  );

  fillDataGapsAndRoundCaps(
    datasets as BarSeriesOption[],
    true,
    generateFillBuckets(datasets as BarSeriesOption[], start, end, period)
  );

  if (forecasts) {
    datasets.push(
      ...processForecast(
        params,
        energyData.statsMetadata,
        forecasts,
        solarSources,
        computedStyles.getPropertyValue("--primary-text-color"),
        energyData.start,
        energyData.end,
        trackY
      )
    );
  }

  return {
    chartData: datasets,
    total: processTotal(energyData.stats, configuredSources),
    start,
    end,
    compareStart,
    compareEnd,
    yAxisFractionDigits: computeYAxisFractionDigits(yMin, yMax, true),
  };
}

const COMBINED_SOLAR_ID = "solar";

function combineSolarSources(
  { localize, energyData }: EnergySolarGraphDataParams,
  sources: SolarSourceTypeEnergyPreference[]
) {
  const statIds = sources.map((source) => source.stat_energy_from);
  const combined: SolarSourceTypeEnergyPreference = {
    resource: "electricity",
    type: "production",
    stat_energy_from: COMBINED_SOLAR_ID,
    name: localize("ui.panel.lovelace.cards.energy.energy_distribution.solar"),
    config_entry_solar_forecast: [
      ...new Set(
        sources.flatMap((source) => source.config_entry_solar_forecast ?? [])
      ),
    ],
  };
  return {
    solarSources: [combined],
    stats: {
      [COMBINED_SOLAR_ID]: sumEnergyStatistics(energyData.stats, statIds),
    },
    statsCompare: energyData.statsCompare && {
      [COMBINED_SOLAR_ID]: sumEnergyStatistics(
        energyData.statsCompare,
        statIds
      ),
    },
  };
}

function processTotal(
  statistics: Statistics,
  solarSources: SolarSourceTypeEnergyPreference[]
) {
  return solarSources.reduce(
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
  { localize, states, formatEntityName, darkMode }: EnergySolarGraphDataParams,
  compareTransform: (ts: Date) => Date,
  period: "5minute" | "hour" | "day" | "month",
  statistics: Statistics,
  statisticsMetaData: Record<string, StatisticsMetaData>,
  solarSources: SolarSourceTypeEnergyPreference[],
  computedStyles: CSSStyleDeclaration,
  trackY: (v: number) => void,
  compare = false
) {
  const data: BarSeriesOption[] = [];
  // The compare transform only applies to the compare dataset; for the main
  // dataset computeStatMidpoint receives `undefined` (loop-invariant).
  const midpointTransform = compare ? compareTransform : undefined;
  // `period` is fixed for the whole call, so resolve the midpoint mode once
  // instead of re-deriving it (and re-comparing the period string) per point.
  const center = period === "hour" || period === "5minute";

  solarSources.forEach((source, idx) => {
    let prevStart: number | null = null;

    const solarProductionData: BarSeriesOption["data"] = [];

    // Process solar production data.
    if (source.stat_energy_from in statistics) {
      const stats = statistics[source.stat_energy_from];

      for (const point of stats) {
        const change = point.change;
        // change is `number | null | undefined`; `== null` matches both null
        // and undefined in one comparison.
        if (change == null || change === 0) {
          continue;
        }
        const pointStart = point.start;
        if (prevStart === pointStart) {
          continue;
        }
        // Inlined computeStatMidpoint with the period branch hoisted out of the
        // loop. Arithmetic and operand order are preserved exactly.
        let midpoint: number;
        if (!center) {
          midpoint = midpointTransform
            ? midpointTransform(new Date(pointStart)).getTime()
            : pointStart;
        } else if (midpointTransform) {
          midpoint =
            (midpointTransform(new Date(pointStart)).getTime() +
              midpointTransform(new Date(point.end)).getTime()) /
            2;
        } else {
          midpoint = (pointStart + point.end) / 2;
        }
        const dataPoint: EnergyDataPoint = [midpoint, change, pointStart];
        solarProductionData.push(dataPoint);
        trackY(change);
        prevStart = pointStart;
      }
    }

    data.push({
      type: "bar",
      cursor: "default",
      id: compare
        ? "compare-" + source.stat_energy_from
        : source.stat_energy_from,
      name: localize(
        "ui.panel.lovelace.cards.energy.energy_solar_graph.production",
        {
          name:
            source.name ||
            getStatisticLabel(
              states,
              formatEntityName,
              source.stat_energy_from,
              statisticsMetaData[source.stat_energy_from]
            ),
        }
      ),
      barMaxWidth: 50,
      itemStyle: {
        borderColor: getEnergyColor(
          computedStyles,
          darkMode,
          false,
          compare,
          "--energy-solar-color",
          idx
        ),
      },
      color: getEnergyColor(
        computedStyles,
        darkMode,
        true,
        compare,
        "--energy-solar-color",
        idx
      ),
      data: solarProductionData,
      stack: compare ? "compare" : "solar",
    });
  });

  return data;
}

function processForecast(
  { localize, states, formatEntityName }: EnergySolarGraphDataParams,
  statisticsMetaData: Record<string, StatisticsMetaData>,
  forecasts: EnergySolarForecasts,
  solarSources: SolarSourceTypeEnergyPreference[],
  borderColor: string,
  start: Date,
  end: Date | undefined,
  trackY: (v: number) => void
) {
  const data: LineSeriesOption[] = [];

  // Recompute the period here intentionally — do NOT reuse the hoisted period
  // from the entry function. processForecast receives the raw `energyData.end`
  // (which may be undefined) whereas the entry function uses `energyData.end ||
  // now`, so the two periods can legitimately differ; collapsing them would
  // change the forecast hour-flooring near an undefined end.
  const period = getSuggestedPeriod(start, end);

  // Process solar forecast data.
  solarSources.forEach((source) => {
    if (source.config_entry_solar_forecast) {
      const forecastsData: Record<string, number> | undefined = {};
      source.config_entry_solar_forecast.forEach((configEntryId) => {
        const forecast = forecasts![configEntryId];
        if (!forecast) {
          return;
        }
        Object.entries(forecast.wh_hours).forEach(([date, value]) => {
          const dateObj = new Date(date);
          if (dateObj < start || (end && dateObj > end)) {
            return;
          }
          if (period === "month") {
            dateObj.setDate(1);
          }
          if (period === "month" || period === "day") {
            dateObj.setHours(0, 0, 0, 0);
          } else {
            dateObj.setMinutes(0, 0, 0);
          }
          const time = dateObj.getTime();
          if (time in forecastsData) {
            forecastsData[time] += value;
          } else {
            forecastsData[time] = value;
          }
        });
      });

      if (forecastsData) {
        const solarForecastData: LineSeriesOption["data"] = [];
        // Center forecast points for sub-daily periods from the gap between
        // the first two entries, clamped to the nominal period so sparse or
        // lone forecast buckets still align with the bars.
        const forecastTimes = Object.keys(forecastsData)
          .map(Number)
          .sort((a, b) => a - b);
        const forecastOffset = getPeriodMidpointOffset(
          period,
          forecastTimes.length >= 2
            ? forecastTimes[1] - forecastTimes[0]
            : undefined
        );
        for (const time of forecastTimes) {
          const kWh = forecastsData[time] / 1000;
          solarForecastData.push([time + forecastOffset, kWh]);
          trackY(kWh);
        }

        if (solarForecastData.length) {
          data.push({
            id: "forecast-" + source.stat_energy_from,
            type: "line",
            stack: "forecast",
            name: localize(
              "ui.panel.lovelace.cards.energy.energy_solar_graph.forecast",
              {
                name:
                  source.name ||
                  getStatisticLabel(
                    states,
                    formatEntityName,
                    source.stat_energy_from,
                    statisticsMetaData[source.stat_energy_from]
                  ),
              }
            ),
            step: false,
            color: borderColor,
            lineStyle: {
              type: [7, 5],
              width: 1.5,
            },
            symbol: "none",
            data: solarForecastData,
          });
        }
      }
    }
  });

  return data;
}
