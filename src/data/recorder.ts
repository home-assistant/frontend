import type { Connection } from "home-assistant-js-websocket";
import { DEFAULT_ENTITY_NAME } from "../common/entity/entity_name_config";
import type { EntityStatesLookup } from "../common/entity/entity_state_lookup";
import { getEntityState } from "../common/entity/entity_state_lookup";
import type { HaDurationData } from "../components/ha-duration-input";
import type { HomeAssistant } from "../types";
import { firstWeekday } from "../common/datetime/first_weekday";
import type { FrontendLocaleData } from "./translation";

export interface RecorderInfo {
  backlog: number;
  db_in_default_location: boolean;
  max_backlog: number;
  migration_in_progress: boolean;
  migration_is_live: boolean;
  recording: boolean;
  thread_running: boolean;
}

export type StatisticType = "change" | "state" | "sum" | "min" | "max" | "mean";

export type StatisticPeriod = "5minute" | "hour" | "day" | "week" | "month";

export type Statistics = Record<string, StatisticValue[]>;

export interface StatisticValue {
  start: number;
  end: number;
  change?: number | null;
  last_reset?: number | null;
  max?: number | null;
  mean?: number | null;
  min?: number | null;
  sum?: number | null;
  state?: number | null;
}

export interface Statistic {
  max?: number | null;
  mean?: number | null;
  min?: number | null;
  change?: number | null;
}

export enum StatisticMeanType {
  NONE = 0,
  ARITHMETIC = 1,
  CIRCULAR = 2,
}

export interface StatisticsMetaData {
  statistics_unit_of_measurement: string | null;
  statistic_id: string;
  source: string;
  name?: string | null;
  has_sum: boolean;
  mean_type: StatisticMeanType;
  unit_class: string | null;
}

export const STATISTIC_TYPES: StatisticsValidationResult["type"][] = [
  "entity_not_recorded",
  "entity_no_longer_recorded",
  "state_class_removed",
  "units_changed",
  "mean_type_changed",
  "no_state",
];

export type StatisticsValidationResult =
  | StatisticsValidationResultNoState
  | StatisticsValidationResultEntityNotRecorded
  | StatisticsValidationResultEntityNoLongerRecorded
  | StatisticsValidationResultStateClassRemoved
  | StatisticsValidationResultUnitsChanged
  | StatisticsValidationResultMeanTypeChanged;

export interface StatisticsValidationResultNoState {
  type: "no_state";
  data: { statistic_id: string };
}

export interface StatisticsValidationResultEntityNoLongerRecorded {
  type: "entity_no_longer_recorded";
  data: { statistic_id: string };
}

export interface StatisticsValidationResultEntityNotRecorded {
  type: "entity_not_recorded";
  data: { statistic_id: string };
}

export interface StatisticsValidationResultStateClassRemoved {
  type: "state_class_removed";
  data: { statistic_id: string };
}

export interface StatisticsValidationResultUnitsChanged {
  type: "units_changed";
  data: {
    statistic_id: string;
    state_unit: string | null;
    state_unit_class: string | null;
    metadata_unit: string | null;
    metadata_unit_class: string | null;
    supported_unit: string | null;
  };
}

export interface StatisticsValidationResultMeanTypeChanged {
  type: "mean_type_changed";
  data: {
    statistic_id: string;
    state_mean_type: StatisticMeanType;
    metadata_mean_type: StatisticMeanType;
  };
}

export const VOLUME_UNITS = ["L", "gal", "ft³", "m³", "CCF", "MCF"] as const;

export const MASS_UNITS = [
  "g",
  "kg",
  "lb",
  "mg",
  "oz",
  "st",
  "t",
  "µg",
] as const;

export const ENERGY_UNITS = [
  "J",
  "kJ",
  "MJ",
  "GJ",
  "mWh",
  "Wh",
  "kWh",
  "MWh",
  "GWh",
  "TWh",
  "cal",
  "kcal",
  "Mcal",
  "Gcal",
  "thm",
] as const;

export interface StatisticsUnitConfiguration {
  energy?: (typeof ENERGY_UNITS)[number];
  power?: "W" | "kW";
  pressure?:
    "Pa" | "hPa" | "kPa" | "bar" | "cbar" | "mbar" | "inHg" | "psi" | "mmHg";
  temperature?: "°C" | "°F" | "K";
  volume?: (typeof VOLUME_UNITS)[number];
  mass?: (typeof MASS_UNITS)[number];
}

const _statisticTypes = [
  "change",
  "last_reset",
  "max",
  "mean",
  "min",
  "state",
  "sum",
] as const;
export type StatisticsTypes = (typeof _statisticTypes)[number][];

export type StatisticsValidationResults = Record<
  string,
  StatisticsValidationResult[]
>;

export const getRecorderInfo = (conn: Connection) =>
  conn.sendMessagePromise<RecorderInfo>({
    type: "recorder/info",
  });

export interface RecorderTableUsage {
  table: string;
  bytes: number;
}

// Byte figures are null when the database cannot report table sizes.
export interface RecorderEntityUsage {
  // null collects rows without a known entity
  entity_id: string | null;
  states: number;
  states_bytes: number | null;
  attributes_bytes: number | null;
}

export interface RecorderStatisticUsage {
  // null collects rows without a known statistic
  statistic_id: string | null;
  source: string | null;
  statistics: number;
  statistics_short_term: number;
  statistics_bytes: number | null;
  statistics_short_term_bytes: number | null;
}

export interface RecorderDatabaseUsage {
  generated_at: string;
  duration: number;
  total_bytes: number;
  free_bytes: number | null;
  // SQLite write-ahead log, not part of total_bytes
  wal_bytes: number | null;
  tables: RecorderTableUsage[] | null;
  entities: RecorderEntityUsage[];
  statistics: RecorderStatisticUsage[];
}

// Without refresh this returns the last report of the past hour, or null.
export const fetchRecorderDatabaseUsage = (
  callWS: HomeAssistant["callWS"],
  refresh = false
) =>
  callWS<RecorderDatabaseUsage | null>({
    type: "recorder/database_usage",
    refresh,
  });

export type EntityRecordingDisabler = "user";

export interface RecorderEntityOptions {
  recording_disabled_by: EntityRecordingDisabler | null;
}

export const getRecorderEntityOptions = (
  hass: Pick<HomeAssistant, "callWS">,
  entity_id: string
) =>
  hass.callWS<RecorderEntityOptions>({
    type: "recorder/entity_options/get",
    entity_id,
  });

export const getStatisticMetadata = (
  callWS: HomeAssistant["callWS"],
  statistic_ids?: string[]
) =>
  callWS<StatisticsMetaData[]>({
    type: "recorder/get_statistics_metadata",
    statistic_ids,
  });

export const fetchStatistics = (
  callWS: HomeAssistant["callWS"],
  startTime: Date,
  endTime?: Date,
  statistic_ids?: string[],
  period: StatisticPeriod = "hour",
  units?: StatisticsUnitConfiguration,
  types?: StatisticsTypes
) =>
  callWS<Statistics>({
    type: "recorder/statistics_during_period",
    start_time: startTime.toISOString(),
    end_time: endTime?.toISOString(),
    statistic_ids,
    period,
    units,
    types,
  });

export const fetchStatistic = (
  callWS: HomeAssistant["callWS"],
  locale: FrontendLocaleData,
  statistic_id: string,
  period: {
    fixed_period?: { start: string | Date; end: string | Date };
    calendar?: { period: string; offset?: number };
    rolling_window?: { duration: HaDurationData; offset?: HaDurationData };
  },
  units?: StatisticsUnitConfiguration
) =>
  callWS<Statistic>({
    type: "recorder/statistic_during_period",
    statistic_id,
    units,
    fixed_period: period.fixed_period
      ? {
          start_time:
            period.fixed_period.start instanceof Date
              ? period.fixed_period.start.toISOString()
              : period.fixed_period.start,
          end_time:
            period.fixed_period.end instanceof Date
              ? period.fixed_period.end.toISOString()
              : period.fixed_period.end,
        }
      : undefined,
    calendar: period.calendar
      ? {
          ...(period.calendar.period === "week"
            ? { first_weekday: firstWeekday(locale).substring(0, 3) }
            : {}),
          ...period.calendar,
        }
      : undefined,
    rolling_window: period.rolling_window,
  });

export const validateStatistics = (callWS: HomeAssistant["callWS"]) =>
  callWS<StatisticsValidationResults>({
    type: "recorder/validate_statistics",
  });

export const updateStatisticsMetadata = (
  callWS: HomeAssistant["callWS"],
  statistic_id: string,
  unit_of_measurement: string | null,
  unit_class: string | null
) =>
  callWS<undefined>({
    type: "recorder/update_statistics_metadata",
    statistic_id,
    unit_of_measurement,
    unit_class,
  });

// Without a range, the statistics are removed completely.
export const clearStatistics = (
  callWS: HomeAssistant["callWS"],
  statistic_ids: string[],
  range?: { start: Date; end: Date }
) =>
  callWS<undefined>({
    type: "recorder/clear_statistics",
    statistic_ids,
    ...(range && {
      start_time: range.start.toISOString(),
      end_time: range.end.toISOString(),
    }),
  });

export const calculateStatisticSumGrowth = (
  values?: StatisticValue[]
): number | null => {
  let growth: number | null = null;

  if (!values) {
    return null;
  }

  for (const value of values) {
    if (value.change === null || value.change === undefined) {
      continue;
    }
    if (growth === null) {
      growth = value.change;
    } else {
      growth += value.change;
    }
  }

  return growth;
};

export const calculateStatisticsSumGrowth = (
  data: Statistics,
  stats: string[]
): number | null => {
  let totalGrowth: number | null = null;

  for (const stat of stats) {
    if (!(stat in data)) {
      continue;
    }
    const statGrowth = calculateStatisticSumGrowth(data[stat]);

    if (statGrowth === null) {
      continue;
    }
    if (totalGrowth === null) {
      totalGrowth = statGrowth;
    } else {
      totalGrowth += statGrowth;
    }
  }

  return totalGrowth;
};

export const statisticsHaveType = (
  stats: StatisticValue[],
  type: StatisticType
) => stats.some((stat) => stat[type] !== undefined && stat[type] !== null);

const mean_stat_types: readonly StatisticType[] = ["mean", "min", "max"];
const sum_stat_types: readonly StatisticType[] = ["sum", "state", "change"];

export const statisticsMetaHasType = (
  metadata: StatisticsMetaData,
  type: StatisticType
) => {
  if (
    mean_stat_types.includes(type) &&
    metadata.mean_type !== StatisticMeanType.NONE
  ) {
    return true;
  }
  if (sum_stat_types.includes(type) && metadata.has_sum) {
    return true;
  }
  return false;
};

export const adjustStatisticsSum = (
  callWS: HomeAssistant["callWS"],
  statistic_id: string,
  start_time: number,
  adjustment: number,
  adjustment_unit_of_measurement: string | null
): Promise<void> => {
  const start_time_iso = new Date(start_time).toISOString();
  return callWS<undefined>({
    type: "recorder/adjust_sum_statistics",
    statistic_id,
    start_time: start_time_iso,
    adjustment,
    adjustment_unit_of_measurement,
  });
};

export const getStatisticLabel = (
  states: EntityStatesLookup,
  formatEntityName: HomeAssistant["formatEntityName"],
  statisticsId: string,
  statisticsMetaData: StatisticsMetaData | undefined
): string => {
  const entity = getEntityState(states, statisticsId);
  if (entity) {
    return formatEntityName(entity, DEFAULT_ENTITY_NAME);
  }
  // External statistics have no entity to resolve a name against.
  return statisticsMetaData?.name || statisticsId;
};

export const getDisplayUnit = (
  states: EntityStatesLookup,
  statisticsId: string | undefined,
  statisticsMetaData: StatisticsMetaData | undefined
): string | null | undefined => {
  let unit: string | undefined;
  if (statisticsId) {
    unit = getEntityState(states, statisticsId)?.attributes.unit_of_measurement;
  }
  return unit === undefined
    ? statisticsMetaData?.statistics_unit_of_measurement
    : unit;
};

export const isExternalStatistic = (statisticsId: string): boolean =>
  statisticsId.includes(":");

export const updateStatisticsIssues = (callWS: HomeAssistant["callWS"]) =>
  callWS<undefined>({ type: "recorder/update_statistics_issues" });
