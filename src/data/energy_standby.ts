import {
  addDays,
  addMilliseconds,
  differenceInDays,
  startOfDay,
  startOfHour,
} from "date-fns";
import type { HassConfig } from "home-assistant-js-websocket";
import { calcDate } from "../common/datetime/calc_date";
import type { EnergyData, EnergyInfo, EnergyPreferences } from "./energy";
import {
  computeConsumptionDataPartial,
  getReferencedStatisticIds,
  getSummedDataPartial,
} from "./energy";
import type { Statistics } from "./recorder";
import { fetchStatistics } from "./recorder";
import type { FrontendLocaleData } from "./translation";
import type { HomeAssistant } from "../types";

/** Hours of each day that count as the quiet hours. */
export const STANDBY_LOWEST_HOURS = 3;

/** A day with fewer hours of statistics is left out, such as today. */
export const STANDBY_MIN_HOURS_PER_DAY = 20;

/** Fewer days than this give no result. */
export const STANDBY_MIN_DAYS = 3;

/** A shorter selected period is widened to the fallback window. */
export const STANDBY_MIN_PERIOD_DAYS = 7;

export const STANDBY_FALLBACK_DAYS = 30;

/** Hourly statistics are fetched for at most this many days. */
export const STANDBY_MAX_DAYS = 366;

const HOURS_PER_YEAR = 8760;

export interface StandbyPowerOptions {
  /** Groups the hours into days; defaults to the browser's local day. */
  getDayKey?: (timestamp: number) => number | string;
  lowestHours?: number;
  minHoursPerDay?: number;
  minDays?: number;
}

export interface StandbyPower {
  /** Standby power in W. */
  power: number;
  /** Days the result is based on. */
  days: number;
  /** kWh per year when the standby power runs all year. */
  energyPerYear: number;
  /** Part of the consumption of those days that is standby, 0 to 1. */
  share?: number;
  /** Power in W of each device during the quiet hours. */
  devices: Record<string, number>;
  /** Standby power in W that no device accounts for. */
  untracked: number;
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

const mean = (values: number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * Standby power from the consumption per hour: for each day the mean of its
 * lowest hours, then the median of the days. The devices are measured in the
 * same hours.
 *
 * @param usedTotal kWh used by the home per hour, by the start of the hour
 * @param devices kWh per hour of each device, by statistic id
 */
export const computeStandbyPower = (
  usedTotal: Record<number, number>,
  devices: Record<string, Record<number, number>> = {},
  options: StandbyPowerOptions = {}
): StandbyPower | undefined => {
  const {
    getDayKey = (timestamp) => startOfDay(timestamp).getTime(),
    lowestHours = STANDBY_LOWEST_HOURS,
    minHoursPerDay = STANDBY_MIN_HOURS_PER_DAY,
    minDays = STANDBY_MIN_DAYS,
  } = options;

  const hoursByDay = new Map<number | string, number[]>();
  for (const key of Object.keys(usedTotal)) {
    const timestamp = Number(key);
    const day = getDayKey(timestamp);
    const hours = hoursByDay.get(day);
    if (hours) {
      hours.push(timestamp);
    } else {
      hoursByDay.set(day, [timestamp]);
    }
  }

  const dayPower: number[] = [];
  const devicePower: Record<string, number[]> = {};
  let totalHours = 0;
  let totalUsed = 0;

  for (const hours of hoursByDay.values()) {
    if (hours.length < minHoursPerDay) {
      continue;
    }
    const used = (timestamp: number) => Math.max(0, usedTotal[timestamp]);
    const quietHours = [...hours]
      .sort((a, b) => used(a) - used(b))
      .slice(0, lowestHours);
    dayPower.push(mean(quietHours.map(used)) * 1000);
    for (const [id, values] of Object.entries(devices)) {
      (devicePower[id] ??= []).push(
        mean(quietHours.map((hour) => Math.max(0, values[hour] ?? 0))) * 1000
      );
    }
    totalHours += hours.length;
    totalUsed += hours.reduce((sum, hour) => sum + used(hour), 0);
  }

  if (!dayPower.length || dayPower.length < minDays) {
    return undefined;
  }

  const power = median(dayPower);
  const deviceMedians = Object.entries(devicePower).map(
    ([id, values]) => [id, median(values)] as const
  );
  const tracked = deviceMedians.reduce((sum, [_id, value]) => sum + value, 0);
  // The medians of the devices can add up to more than the median of the home
  const scale = tracked > power ? power / tracked : 1;
  const deviceResult: Record<string, number> = {};
  for (const [id, value] of deviceMedians) {
    deviceResult[id] = value * scale;
  }

  return {
    power,
    days: dayPower.length,
    energyPerYear: (power * HOURS_PER_YEAR) / 1000,
    share:
      totalUsed > 0
        ? Math.min(1, ((power / 1000) * totalHours) / totalUsed)
        : undefined,
    devices: deviceResult,
    untracked: Math.max(0, power - tracked),
  };
};

/**
 * Average price paid per kWh imported from the grid, over the hours that have
 * both an import and a cost statistic. Undefined when there are none.
 */
export const calculateGridImportPrice = (
  prefs: EnergyPreferences,
  info: EnergyInfo,
  stats: Statistics
): number | undefined => {
  let energy = 0;
  let cost = 0;
  for (const source of prefs.energy_sources) {
    if (source.type !== "grid" || !source.stat_energy_from) {
      continue;
    }
    const costStatId =
      source.stat_cost || info.cost_sensors[source.stat_energy_from];
    if (!costStatId) {
      continue;
    }
    const costByHour = new Map(
      (stats[costStatId] ?? []).map((stat) => [stat.start, stat.change])
    );
    for (const stat of stats[source.stat_energy_from] ?? []) {
      const hourCost = costByHour.get(stat.start);
      if (
        stat.change === null ||
        stat.change === undefined ||
        hourCost === null ||
        hourCost === undefined
      ) {
        continue;
      }
      energy += stat.change;
      cost += hourCost;
    }
  }
  return energy > 0 ? cost / energy : undefined;
};

/**
 * The days the standby power is measured over: the given period, or the 30
 * full days up to its end when it is shorter than a week.
 */
export const getStandbyPowerWindow = (
  start: Date,
  end: Date | undefined,
  locale: FrontendLocaleData,
  config: HassConfig,
  now = new Date()
): { start: Date; end: Date; widened: boolean } => {
  // A period ends at the last millisecond of its last day
  const windowEnd =
    !end || end > now ? startOfHour(now) : addMilliseconds(end, 1);
  const days = differenceInDays(windowEnd, start);
  if (days < STANDBY_MIN_PERIOD_DAYS) {
    const lastDayEnd = calcDate(windowEnd, startOfDay, locale, config);
    return {
      start: calcDate(
        lastDayEnd,
        addDays,
        locale,
        config,
        -STANDBY_FALLBACK_DAYS
      ),
      end: lastDayEnd,
      widened: true,
    };
  }
  return {
    start:
      days > STANDBY_MAX_DAYS
        ? calcDate(
            addDays(windowEnd, -STANDBY_MAX_DAYS),
            startOfDay,
            locale,
            config
          )
        : start,
    end: windowEnd,
    widened: false,
  };
};

/** Statistics the standby power needs per hour. */
export const getStandbyPowerStatisticIds = (
  prefs: EnergyPreferences,
  info: EnergyInfo
): string[] => [
  ...new Set(
    getReferencedStatisticIds(prefs, info, [
      "grid",
      "solar",
      "home",
      "battery",
      "device",
    ])
  ),
];

const statisticsRequests = new WeakMap<
  EnergyData,
  Map<string, Promise<Statistics>>
>();

/**
 * Hourly statistics for the standby power. Cards that show the same energy
 * data share the request and its result, until the collection has new data.
 */
export const fetchStandbyPowerStatistics = (
  callWS: HomeAssistant["callWS"],
  data: EnergyData,
  start: Date,
  end: Date,
  statIds: string[]
): Promise<Statistics> => {
  const requests =
    statisticsRequests.get(data) ?? new Map<string, Promise<Statistics>>();
  statisticsRequests.set(data, requests);
  const key = [start.getTime(), end.getTime(), ...statIds].join();
  const cached = requests.get(key);
  if (cached) {
    return cached;
  }
  const request = fetchStatistics(
    callWS,
    start,
    end,
    statIds,
    "hour",
    { energy: "kWh" },
    ["change"]
  );
  requests.set(key, request);
  // A failed request is not kept, so the next one tries again
  request.catch(() => requests.delete(key));
  return request;
};

/** Devices that are not part of another device's statistic. */
export const getStandbyPowerDeviceIds = (prefs: EnergyPreferences): string[] =>
  prefs.device_consumption
    .filter((device) => !device.included_in_stat)
    .map((device) => device.stat_consumption);

/**
 * Standby power from hourly statistics, with the home's consumption worked
 * out the same way as on the rest of the energy dashboard.
 */
export const computeStandbyPowerFromStatistics = (
  data: Pick<EnergyData, "prefs" | "info">,
  stats: Statistics,
  options?: StandbyPowerOptions
): StandbyPower | undefined => {
  const summedData = getSummedDataPartial({
    ...data,
    stats,
  } as EnergyData);
  const consumption = computeConsumptionDataPartial(summedData);

  // An hour that a grid import statistic misses would count as no import
  const importHours = data.prefs.energy_sources.flatMap((source) =>
    source.type === "grid" && source.stat_energy_from
      ? [
          new Set(
            (stats[source.stat_energy_from] ?? [])
              .filter(
                (stat) => stat.change !== null && stat.change !== undefined
              )
              .map((stat) => stat.start)
          ),
        ]
      : []
  );
  const usedTotal: Record<number, number> = {};
  for (const timestamp of summedData.timestamps) {
    if (
      summedData.home?.[timestamp] !== undefined ||
      importHours.every((hours) => hours.has(timestamp))
    ) {
      usedTotal[timestamp] = consumption.used_total[timestamp];
    }
  }

  const devices: Record<string, Record<number, number>> = {};
  for (const id of getStandbyPowerDeviceIds(data.prefs)) {
    const values: Record<number, number> = {};
    for (const stat of stats[id] ?? []) {
      if (stat.change !== null && stat.change !== undefined) {
        values[stat.start] = stat.change;
      }
    }
    devices[id] = values;
  }

  return computeStandbyPower(usedTotal, devices, options);
};
