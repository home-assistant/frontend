import {
  addDays,
  addHours,
  addMilliseconds,
  addMonths,
  addYears,
  differenceInDays,
  differenceInMonths,
  endOfDay,
  isFirstDayOfMonth,
  isLastDayOfMonth,
  startOfDay,
} from "date-fns";
import type {
  Collection,
  Connection,
  HassEntityState,
} from "home-assistant-js-websocket";
import { createStore, getCollection } from "home-assistant-js-websocket";
import memoizeOne from "memoize-one";
import {
  calcDate,
  calcDateDifferenceProperty,
  calcDateProperty,
  shiftToServerTimeZone,
} from "../common/datetime/calc_date";
import type { DateRange } from "../common/datetime/calc_date_range";
import { calcDateRange } from "../common/datetime/calc_date_range";
import { computeAreaName } from "../common/entity/compute_area_name";
import { getEntityAreaId } from "../common/entity/context/get_entity_context";
import type { EntityNameItem } from "../common/entity/entity_name_config";
import type { EntityStatesLookup } from "../common/entity/entity_state_lookup";
import { getEntityState } from "../common/entity/entity_state_lookup";
import { formatNumberWithUnit } from "../common/number/format_number";
import { normalizeValueBySIPrefix } from "../common/number/normalize-by-si-prefix";
import { groupBy } from "../common/util/group-by";
import { generateUuidV4 } from "../common/util/uuid";
import type { HomeAssistant, HomeAssistantRegistries } from "../types";
import { fileDownload } from "../util/file_download";
import type {
  StatisticPeriod,
  Statistics,
  StatisticsMetaData,
  StatisticsUnitConfiguration,
  StatisticValue,
} from "./recorder";
import {
  calculateStatisticSumGrowth,
  fetchStatistics,
  getDisplayUnit,
  getStatisticLabel,
  getStatisticMetadata,
  ENERGY_UNITS,
  VOLUME_UNITS,
} from "./recorder";

export const ENERGY_COLLECTION_KEY_PREFIX = "energy_";

// Collection key for the statistics-based energy dashboard views (Overview,
// Electricity, Gas, Water).
export const DEFAULT_ENERGY_COLLECTION_KEY = "energy_dashboard";
// Collection key for the real-time "Now" view (live power + 5-minute stats).
export const DEFAULT_POWER_COLLECTION_KEY = "energy_dashboard_now";

// All collection keys created this session
const energyCollectionKeys = new Set<string | undefined>();

// Validate that a string is a valid energy collection key.
export function validateEnergyCollectionKey(key: string | undefined) {
  if (!key?.startsWith(ENERGY_COLLECTION_KEY_PREFIX)) {
    throw new Error(
      `Collection keys must start with ${ENERGY_COLLECTION_KEY_PREFIX}.`
    );
  }
}

export const emptyGridSourceEnergyPreference =
  (): GridSourceTypeEnergyPreference => ({
    type: "grid",
    stat_energy_from: null,
    stat_energy_to: null,
    stat_cost: null,
    stat_compensation: null,
    entity_energy_price: null,
    number_energy_price: null,
    entity_energy_price_export: null,
    number_energy_price_export: null,
  });

export const emptySolarEnergyPreference =
  (): SolarSourceTypeEnergyPreference => ({
    type: "solar",
    stat_energy_from: "",
    config_entry_solar_forecast: null,
  });

export const emptyHomeEnergyPreference =
  (): HomeSourceTypeEnergyPreference => ({
    type: "home",
    stat_energy_to: "",
  });

export const emptyGasEnergyPreference = (): GasSourceTypeEnergyPreference => ({
  type: "gas",
  stat_energy_from: "",
  stat_cost: null,
  entity_energy_price: null,
  number_energy_price: null,
});

export const emptyHeatEnergyPreference =
  (): HeatSourceTypeEnergyPreference => ({
    type: "heat",
    stat_energy_from: "",
    stat_cost: null,
    entity_energy_price: null,
    number_energy_price: null,
  });

export const emptyWaterEnergyPreference =
  (): WaterSourceTypeEnergyPreference => ({
    type: "water",
    stat_energy_from: "",
    stat_cost: null,
    entity_energy_price: null,
    number_energy_price: null,
  });

interface EnergySolarForecast {
  wh_hours: Record<string, number>;
}
export type EnergySolarForecasts = Record<string, EnergySolarForecast>;

export interface DeviceConsumptionEnergyPreference {
  // This is an ever increasing value
  stat_consumption: string;
  stat_rate?: string;
  name?: string;
  included_in_stat?: string;
  floor_id?: string;
}

export interface PowerConfig {
  stat_rate?: string; // Standard single sensor
  stat_rate_inverted?: string; // Inverted single sensor
  stat_rate_from?: string; // Battery: discharge / Grid: consumption
  stat_rate_to?: string; // Battery: charge / Grid: return
}

/**
 * Grid source format.
 * Each grid connection is a single object with import/export/power together.
 * Multiple grid sources are allowed.
 */
export interface GridSourceTypeEnergyPreference {
  type: "grid";

  // Import meter
  stat_energy_from: string | null;

  // Export meter
  stat_energy_to: string | null;

  // Import cost tracking
  stat_cost: string | null;
  entity_energy_price: string | null;
  number_energy_price: number | null;

  // Export compensation tracking
  stat_compensation: string | null;
  entity_energy_price_export: string | null;
  number_energy_price_export: number | null;

  // Power measurement
  stat_rate?: string; // always available if power_config is set
  power_config?: PowerConfig;

  name?: string;
}

export interface SolarSourceTypeEnergyPreference {
  type: "solar";

  stat_energy_from: string;
  stat_rate?: string;
  config_entry_solar_forecast: string[] | null;
  name?: string;
}

export interface HomeSourceTypeEnergyPreference {
  type: "home";

  stat_energy_to: string;
  stat_rate?: string;
  name?: string;
}

export interface BatteryTotalsSourceTypeEnergyPreference {
  type: "battery";
  stat_energy_from: string; // out of the battery
  stat_energy_to: string; // into the battery
  stat_rate?: string; // always available if power_config is set
  power_config?: PowerConfig;
  stat_soc?: string;
  capacity?: number; // usable capacity in kWh, used to weight the combined SOC
  entity_capacity?: string; // sensor reporting usable capacity in an energy unit
  name?: string;
}

// Non-negative power sensors, any subset
export interface BatteryDirectionsPowerConfig {
  stat_rate_from_grid?: string; // grid → battery
  stat_rate_from_solar?: string; // solar → battery
  stat_rate_to_home?: string; // battery → home
  stat_rate_to_grid?: string; // battery → grid
}

// A missing direction is 0. At least one charge and one discharge direction is
// required, so getBatteryEnergyStatIds never returns an empty list.
export interface BatteryDirectionsSourceTypeEnergyPreference {
  type: "battery";
  stat_energy_from?: undefined;
  stat_energy_to?: undefined;
  stat_energy_from_grid?: string; // grid → battery
  stat_energy_from_solar?: string; // solar → battery
  stat_energy_to_home?: string; // battery → home
  stat_energy_to_grid?: string; // battery → grid
  // Net power generated from power_config, + discharge and − charge
  stat_rate?: string;
  power_config?: BatteryDirectionsPowerConfig;
  stat_soc?: string;
  capacity?: number;
  entity_capacity?: string;
  name?: string;
}

export type BatterySourceTypeEnergyPreference =
  | BatteryTotalsSourceTypeEnergyPreference
  | BatteryDirectionsSourceTypeEnergyPreference;

export interface BatteryFlowStatIds {
  grid_to_battery?: string;
  solar_to_battery?: string;
  battery_to_home?: string;
  battery_to_grid?: string;
}

export const BATTERY_FLOW_KEYS = [
  "grid_to_battery",
  "solar_to_battery",
  "battery_to_home",
  "battery_to_grid",
] as const satisfies readonly (keyof BatteryFlowStatIds)[];

export const isBatteryDirections = (
  source: BatterySourceTypeEnergyPreference
): source is BatteryDirectionsSourceTypeEnergyPreference => {
  const directions = source as BatteryDirectionsSourceTypeEnergyPreference;
  return !!(
    directions.stat_energy_from_grid ||
    directions.stat_energy_from_solar ||
    directions.stat_energy_to_home ||
    directions.stat_energy_to_grid
  );
};

/** The direction statistics, or undefined for a battery configured with totals. */
export const getBatteryFlowStatIds = (
  source: BatterySourceTypeEnergyPreference
): BatteryFlowStatIds | undefined =>
  isBatteryDirections(source)
    ? {
        grid_to_battery: source.stat_energy_from_grid || undefined,
        solar_to_battery: source.stat_energy_from_solar || undefined,
        battery_to_home: source.stat_energy_to_home || undefined,
        battery_to_grid: source.stat_energy_to_grid || undefined,
      }
    : undefined;

/** The direction power sensors, or undefined for a battery configured with totals. */
export const getBatteryFlowPowerIds = (
  source: BatterySourceTypeEnergyPreference
): BatteryFlowStatIds | undefined =>
  isBatteryDirections(source)
    ? {
        grid_to_battery: source.power_config?.stat_rate_from_grid || undefined,
        solar_to_battery:
          source.power_config?.stat_rate_from_solar || undefined,
        battery_to_home: source.power_config?.stat_rate_to_home || undefined,
        battery_to_grid: source.power_config?.stat_rate_to_grid || undefined,
      }
    : undefined;

/** Statistics whose sum is the energy going into and coming out of the battery. */
export const getBatteryEnergyStatIds = (
  source: BatterySourceTypeEnergyPreference
): { charge: string[]; discharge: string[] } => {
  if (!isBatteryDirections(source)) {
    return {
      charge: [source.stat_energy_to],
      discharge: [source.stat_energy_from],
    };
  }
  const ids = (...stats: (string | undefined)[]) =>
    stats.filter((id): id is string => !!id);
  return {
    charge: ids(source.stat_energy_from_grid, source.stat_energy_from_solar),
    discharge: ids(source.stat_energy_to_home, source.stat_energy_to_grid),
  };
};

/** Identifies a battery in page keys and lookups. */
export const getBatteryPrimaryStat = (
  source: BatterySourceTypeEnergyPreference
): string => {
  const { charge, discharge } = getBatteryEnergyStatIds(source);
  return discharge[0] ?? charge[0] ?? "";
};
export interface GasSourceTypeEnergyPreference {
  type: "gas";

  // kWh/volume meter
  stat_energy_from: string;

  // Flow rate (m³/h, L/min, etc.)
  stat_rate?: string;

  // $ meter
  stat_cost: string | null;

  // Can be used to generate costs if stat_cost omitted
  entity_energy_price: string | null;
  number_energy_price: number | null;
  unit_of_measurement?: string | null;

  name?: string;
}

export interface HeatSourceTypeEnergyPreference {
  type: "heat";
  stat_energy_from: string;
  stat_rate?: string;
  stat_cost?: string | null;
  entity_energy_price?: string | null;
  number_energy_price?: number | null;
  name?: string;
}

export interface WaterSourceTypeEnergyPreference {
  type: "water";

  // volume meter
  stat_energy_from: string;

  // Flow rate (L/min, gal/min, m³/h, etc.)
  stat_rate?: string;

  // $ meter
  stat_cost: string | null;

  // Can be used to generate costs if stat_cost omitted
  entity_energy_price: string | null;
  number_energy_price: number | null;
  unit_of_measurement?: string | null;

  name?: string;
}

export type FixedCostType = "grid" | "gas" | "water" | "heat";

export type FixedCostPeriod = "day" | "month" | "year";

export interface FixedCostEnergyPreference {
  id: string;
  type: FixedCostType;
  name: string;
  // Charged at the start of each period, exactly one of these is set
  number_amount: number | null;
  entity_amount: string | null;
  period: FixedCostPeriod;
}

export const emptyFixedCostEnergyPreference = (
  type: FixedCostType
): FixedCostEnergyPreference => ({
  id: generateUuidV4(),
  type,
  name: "",
  number_amount: null,
  entity_amount: null,
  period: "day",
});

export type EnergySource =
  | SolarSourceTypeEnergyPreference
  | HomeSourceTypeEnergyPreference
  | GridSourceTypeEnergyPreference
  | BatterySourceTypeEnergyPreference
  | GasSourceTypeEnergyPreference
  | WaterSourceTypeEnergyPreference
  | HeatSourceTypeEnergyPreference;

export interface EnergyPreferences {
  energy_sources: EnergySource[];
  device_consumption: DeviceConsumptionEnergyPreference[];
  device_consumption_water: DeviceConsumptionEnergyPreference[];
  device_consumption_gas: DeviceConsumptionEnergyPreference[];
  device_consumption_heat: DeviceConsumptionEnergyPreference[];
  fixed_costs: FixedCostEnergyPreference[];
}

export const EMPTY_PREFERENCES: EnergyPreferences = {
  energy_sources: [],
  device_consumption: [],
  device_consumption_water: [],
  device_consumption_gas: [],
  device_consumption_heat: [],
  fixed_costs: [],
};

export interface EnergyInfo {
  cost_sensors: Record<string, string>;
  // Fixed cost id to the entity ID of its cost sensor
  fixed_cost_sensors: Record<string, string>;
  solar_forecast_domains: string[];
}

export interface EnergyValidationIssue {
  type: string;
  affected_entities: [string, string | number | null][];
  translation_placeholders: Record<string, string> | null;
}

export interface EnergyPreferencesValidation {
  energy_sources: EnergyValidationIssue[][];
  device_consumption: EnergyValidationIssue[][];
  device_consumption_water: EnergyValidationIssue[][];
  device_consumption_gas: EnergyValidationIssue[][];
  device_consumption_heat: EnergyValidationIssue[][];
  fixed_costs: EnergyValidationIssue[][];
}

export const getEnergyInfo = (callWS: HomeAssistant["callWS"]) =>
  callWS<EnergyInfo>({
    type: "energy/info",
  });

export const getEnergyPreferenceValidation = async (
  callWS: HomeAssistant["callWS"],
  loadBackendTranslation: HomeAssistant["loadBackendTranslation"]
) => {
  await loadBackendTranslation("issues", "energy");
  return callWS<EnergyPreferencesValidation>({
    type: "energy/validate",
  });
};

export const getEnergyPreferences = (callWS: HomeAssistant["callWS"]) =>
  callWS<EnergyPreferences>({
    type: "energy/get_prefs",
  });

export const saveEnergyPreferences = async (
  callWS: HomeAssistant["callWS"],
  connection: Connection,
  panelUrl: string,
  prefs: Partial<EnergyPreferences>
) => {
  const newPrefs = callWS<EnergyPreferences>({
    type: "energy/save_prefs",
    ...prefs,
  });
  clearEnergyCollectionPreferences(connection, panelUrl);
  return newPrefs;
};

export type FossilEnergyConsumption = Record<string, number>;

export const getFossilEnergyConsumption = async (
  callWS: HomeAssistant["callWS"],
  startTime: Date,
  energy_statistic_ids: string[],
  co2_statistic_id: string,
  endTime?: Date,
  period: "5minute" | "hour" | "day" | "month" = "hour"
) =>
  callWS<FossilEnergyConsumption>({
    type: "energy/fossil_energy_consumption",
    start_time: startTime.toISOString(),
    end_time: endTime?.toISOString(),
    energy_statistic_ids,
    co2_statistic_id,
    period,
  });

export interface EnergySourceByType {
  grid?: GridSourceTypeEnergyPreference[];
  solar?: SolarSourceTypeEnergyPreference[];
  home?: HomeSourceTypeEnergyPreference[];
  battery?: BatterySourceTypeEnergyPreference[];
  gas?: GasSourceTypeEnergyPreference[];
  water?: WaterSourceTypeEnergyPreference[];
  heat?: HeatSourceTypeEnergyPreference[];
}

export const energySourcesByType = (prefs: EnergyPreferences) =>
  groupBy(prefs.energy_sources, (item) => item.type) as EnergySourceByType;

export type FixedCostsByType = Partial<
  Record<FixedCostType, FixedCostEnergyPreference[]>
>;

export const fixedCostsByType = (prefs: EnergyPreferences) =>
  groupBy(prefs.fixed_costs, (item) => item.type) as FixedCostsByType;

/** Sum of the fixed costs, or undefined without cost data. */
export const calculateFixedCostTotal = (
  fixedCosts: FixedCostEnergyPreference[],
  info: EnergyInfo,
  stats: Statistics
): number | undefined => {
  let total: number | undefined;
  for (const fixedCost of fixedCosts) {
    const statId = info.fixed_cost_sensors[fixedCost.id];
    const cost = statId ? calculateStatisticSumGrowth(stats[statId]) : null;
    if (cost !== null) {
      total = (total ?? 0) + cost;
    }
  }
  return total;
};

/** Cost of one metered flow, or undefined without cost data. */
const calculateFlowCost = (
  energyStatId: string | null,
  costStatId: string | null | undefined,
  info: EnergyInfo,
  stats: Statistics
): number | undefined => {
  if (!energyStatId) {
    return undefined;
  }
  const statId = costStatId || info.cost_sensors[energyStatId];
  if (!statId) {
    return undefined;
  }
  const cost = calculateStatisticSumGrowth(stats[statId]);
  if (calculateStatisticSumGrowth(stats[energyStatId]) === null && !cost) {
    return undefined;
  }
  return cost ?? 0;
};

/** Import cost minus export compensation, or undefined without cost data. */
export const calculateGridNetCost = (
  sources: GridSourceTypeEnergyPreference[],
  info: EnergyInfo,
  stats: Statistics
): number | undefined => {
  let total: number | undefined;
  for (const source of sources) {
    const cost = calculateFlowCost(
      source.stat_energy_from,
      source.stat_cost,
      info,
      stats
    );
    const compensation = calculateFlowCost(
      source.stat_energy_to,
      source.stat_compensation,
      info,
      stats
    );
    if (cost !== undefined || compensation !== undefined) {
      total = (total ?? 0) + (cost ?? 0) - (compensation ?? 0);
    }
  }
  return total;
};

/**
 * Cost of a source type plus its fixed costs, or undefined without cost data.
 * Grid cost is net of export compensation.
 */
export const calculateSourceTypeCost = (
  type: FixedCostType,
  prefs: EnergyPreferences,
  info: EnergyInfo,
  stats: Statistics
): number | undefined => {
  const sources = energySourcesByType(prefs);
  // Like the sources table, fixed costs only count next to a source
  if (!sources[type]?.length) {
    return undefined;
  }
  let total: number | undefined;
  if (type === "grid") {
    total = calculateGridNetCost(sources.grid!, info, stats);
  } else {
    for (const source of sources[type]!) {
      const cost = calculateFlowCost(
        source.stat_energy_from,
        source.stat_cost,
        info,
        stats
      );
      if (cost !== undefined) {
        total = (total ?? 0) + cost;
      }
    }
  }
  const fixedCost = calculateFixedCostTotal(
    fixedCostsByType(prefs)[type] ?? [],
    info,
    stats
  );
  return total === undefined && fixedCost === undefined
    ? undefined
    : (total ?? 0) + (fixedCost ?? 0);
};

const ENERGY_DEVICE_NAME = [
  { type: "parent_device" },
  { type: "device" },
] satisfies EntityNameItem[];

const ENERGY_DEVICE_ENTITY_NAME = [
  { type: "parent_device" },
  { type: "device" },
  { type: "entity" },
] satisfies EntityNameItem[];

/**
 * Display name of an individual device. A name set by the user always wins;
 * otherwise the device is named like an entity without the entity part, so
 * the energy and power sensors of one device share a name. Entities without a
 * device and statistics without an entity keep the statistic label.
 *
 * `includeEntityName` adds the entity name back for devices that would
 * otherwise share a name with another device in the same list, see
 * `computeAmbiguousEnergyDevices`.
 */
export const computeEnergyLabel = (
  states: EntityStatesLookup,
  formatEntityName: HomeAssistant["formatEntityName"],
  statisticId: string,
  statisticsMetaData?: StatisticsMetaData,
  customName?: string,
  includeEntityName = false
): string => {
  if (customName) {
    return customName;
  }

  const entity = getEntityState(states, statisticId);
  const deviceName =
    entity &&
    formatEntityName(
      entity,
      includeEntityName ? ENERGY_DEVICE_ENTITY_NAME : ENERGY_DEVICE_NAME
    );
  if (deviceName) {
    return deviceName;
  }

  return getStatisticLabel(
    states,
    formatEntityName,
    statisticId,
    statisticsMetaData
  );
};

/**
 * Name that cards show as "<name> charged" and "<name> discharged". Unnamed
 * batteries configured with totals are labelled by each statistic instead.
 */
export const getBatteryName = (
  states: EntityStatesLookup,
  formatEntityName: HomeAssistant["formatEntityName"],
  source: BatterySourceTypeEnergyPreference,
  statsMetadata?: Record<string, StatisticsMetaData>
): string | undefined => {
  if (source.name || !isBatteryDirections(source)) {
    return source.name;
  }
  const primary = getBatteryPrimaryStat(source);
  return computeEnergyLabel(
    states,
    formatEntityName,
    primary,
    statsMetadata?.[primary]
  );
};

/** Resolve floor totals for display without persisting inferred parent links. */
export const resolveFloorMeters = (
  devices: DeviceConsumptionEnergyPreference[],
  registries: HomeAssistantRegistries,
  statisticKey: "stat_consumption" | "stat_rate" = "stat_consumption"
): DeviceConsumptionEnergyPreference[] => {
  if (!devices.some((device) => device.floor_id)) {
    return devices;
  }

  const meters = new Map<string, string>();
  for (const device of devices) {
    // An energy-only meter cannot supply a total for the live power flow.
    if (
      device.floor_id &&
      registries.floors[device.floor_id] &&
      device[statisticKey]
    ) {
      meters.set(device.floor_id, device.stat_consumption);
    }
  }

  return devices.map((device) => {
    if (device.floor_id) {
      const floor = registries.floors[device.floor_id];
      // A removed floor should no longer override the meter's physical area.
      return floor
        ? { ...device, name: device.name || floor.name }
        : { ...device, floor_id: undefined };
    }
    if (device.included_in_stat) {
      return device;
    }

    // Energy-only circuits can still connect live appliances to a floor meter.
    const id = device[statisticKey] ?? device.stat_consumption;
    const areaId = getEntityAreaId(id, registries.entities, registries.devices);
    const floorId = areaId && registries.areas[areaId]?.floor_id;
    const parent = floorId && meters.get(floorId);
    return parent && parent !== device.stat_consumption
      ? { ...device, included_in_stat: parent }
      : device;
  });
};

export const computeEnergyStatisticArea = (
  registries: HomeAssistantRegistries,
  statisticId: string
): string | undefined => {
  const areaId = getEntityAreaId(
    statisticId,
    registries.entities,
    registries.devices
  );
  const area = areaId ? registries.areas[areaId] : undefined;
  return area ? computeAreaName(area) : undefined;
};

/**
 * Statistic ids of the devices that would share their label with another
 * device in the same list, which happens when one device has several meters of
 * the same type. Those are named with the entity name as well, so they stay
 * apart in the charts. Lists hold one type of device, so an energy meter and a
 * water meter of one device never collide. Separate devices that only share
 * a name keep their label when their entity names match too, since adding
 * those would not tell them apart, unless a custom name takes the same label.
 */
export const computeAmbiguousEnergyDevices = (
  states: EntityStatesLookup,
  formatEntityName: HomeAssistant["formatEntityName"],
  devices: Partial<DeviceConsumptionEnergyPreference>[],
  statisticKey: "stat_consumption" | "stat_rate" = "stat_consumption"
): Set<string> => {
  const statisticIdsByLabel = new Map<string, Set<string>>();
  const named = new Set<string>();

  for (const device of devices) {
    const statisticId = device[statisticKey];
    if (!statisticId) {
      continue;
    }
    const entity = getEntityState(states, statisticId);
    // A name set by the user is the label, so it counts towards a collision,
    // but it is never the one that gives way. Statistics named after their
    // entity or their metadata are distinct enough already.
    const label =
      device.name || (entity && formatEntityName(entity, ENERGY_DEVICE_NAME));
    if (!label) {
      continue;
    }
    if (device.name) {
      named.add(statisticId);
    }
    const statisticIds = statisticIdsByLabel.get(label);
    if (statisticIds) {
      statisticIds.add(statisticId);
    } else {
      statisticIdsByLabel.set(label, new Set([statisticId]));
    }
  }

  const ambiguous = new Set<string>();
  for (const statisticIds of statisticIdsByLabel.values()) {
    if (statisticIds.size > 1) {
      const unnamed = [...statisticIds].filter((id) => !named.has(id));
      const entityLabels = new Set(
        unnamed.map((statisticId) =>
          formatEntityName(
            getEntityState(states, statisticId)!,
            ENERGY_DEVICE_ENTITY_NAME
          )
        )
      );
      if (unnamed.length < statisticIds.size || entityLabels.size > 1) {
        for (const statisticId of unnamed) {
          ambiguous.add(statisticId);
        }
      }
    }
  }

  return ambiguous;
};

/**
 * Device labels keyed by statistic id. Cards that show live power or flow
 * key their nodes by `stat_rate` instead of `stat_consumption`; devices
 * without the requested statistic are left out.
 */
export const computeEnergyDeviceLabels = (
  states: EntityStatesLookup,
  formatEntityName: HomeAssistant["formatEntityName"],
  devices: DeviceConsumptionEnergyPreference[],
  statsMetadata?: Record<string, StatisticsMetaData>,
  statisticKey: "stat_consumption" | "stat_rate" = "stat_consumption"
): Record<string, string> => {
  const labels: Record<string, string> = {};
  const ambiguous = computeAmbiguousEnergyDevices(
    states,
    formatEntityName,
    devices,
    statisticKey
  );

  for (const device of devices) {
    const statisticId = device[statisticKey];
    if (statisticId) {
      labels[statisticId] = computeEnergyLabel(
        states,
        formatEntityName,
        statisticId,
        statsMetadata?.[statisticId],
        device.name,
        ambiguous.has(statisticId)
      );
    }
  }

  return labels;
};

export interface EnergyData {
  start: Date;
  end?: Date;
  startCompare?: Date;
  endCompare?: Date;
  compareMode?: CompareMode;
  combineSources?: boolean;
  prefs: EnergyPreferences;
  info: EnergyInfo;
  stats: Statistics;
  statsMetadata: Record<string, StatisticsMetaData>;
  // Only while comparing with an earlier period
  statsCompare?: Statistics;
  co2SignalEntity?: string;
  fossilEnergyConsumption?: FossilEnergyConsumption;
  fossilEnergyConsumptionCompare?: FossilEnergyConsumption;
  waterUnit: string;
  gasUnit: string;
}

export const getReferencedStatisticIds = (
  prefs: EnergyPreferences,
  info: EnergyInfo,
  includeTypes?: string[]
): string[] => {
  const statIDs: string[] = [];

  for (const source of prefs.energy_sources) {
    if (includeTypes && !includeTypes.includes(source.type)) {
      continue;
    }

    if (source.type === "solar") {
      statIDs.push(source.stat_energy_from);
      continue;
    }

    if (source.type === "home") {
      statIDs.push(source.stat_energy_to);
      continue;
    }

    if (
      source.type === "gas" ||
      source.type === "water" ||
      source.type === "heat"
    ) {
      statIDs.push(source.stat_energy_from);

      if (source.stat_cost) {
        statIDs.push(source.stat_cost);
      }
      const costStatId = info.cost_sensors[source.stat_energy_from];
      if (costStatId) {
        statIDs.push(costStatId);
      }
      continue;
    }

    if (source.type === "battery") {
      const { charge, discharge } = getBatteryEnergyStatIds(source);
      statIDs.push(...discharge, ...charge);
      continue;
    }

    // grid source
    if (source.stat_energy_from) {
      statIDs.push(source.stat_energy_from);
      if (source.stat_cost) {
        statIDs.push(source.stat_cost);
      }
      const importCostStatId = info.cost_sensors[source.stat_energy_from];
      if (importCostStatId) {
        statIDs.push(importCostStatId);
      }
    }

    if (source.stat_energy_to) {
      statIDs.push(source.stat_energy_to);
      if (source.stat_compensation) {
        statIDs.push(source.stat_compensation);
      }
      const exportCostStatId = info.cost_sensors[source.stat_energy_to];
      if (exportCostStatId) {
        statIDs.push(exportCostStatId);
      }
    }
  }
  if (!(includeTypes && !includeTypes.includes("device"))) {
    statIDs.push(...prefs.device_consumption.map((d) => d.stat_consumption));
  }
  if (!(includeTypes && !includeTypes.includes("water"))) {
    statIDs.push(
      ...prefs.device_consumption_water.map((d) => d.stat_consumption)
    );
  }
  if (!(includeTypes && !includeTypes.includes("gas"))) {
    statIDs.push(
      ...prefs.device_consumption_gas.map((d) => d.stat_consumption)
    );
  }
  if (!(includeTypes && !includeTypes.includes("heat"))) {
    statIDs.push(
      ...prefs.device_consumption_heat.map((d) => d.stat_consumption)
    );
  }
  for (const fixedCost of prefs.fixed_costs) {
    if (includeTypes && !includeTypes.includes(fixedCost.type)) {
      continue;
    }
    const costStatId = info.fixed_cost_sensors[fixedCost.id];
    if (costStatId) {
      statIDs.push(costStatId);
    }
  }

  return statIDs;
};

export const getReferencedStatisticIdsPower = (
  prefs: EnergyPreferences
): string[] => {
  const statIDs: (string | undefined)[] = [];

  for (const source of prefs.energy_sources) {
    // No card consumes heat power statistics yet.
    if (source.type === "heat") {
      continue;
    }

    if (source.type === "gas" || source.type === "water") {
      if (source.stat_rate) {
        statIDs.push(source.stat_rate);
      }
      continue;
    }

    if (source.type === "solar" || source.type === "home") {
      statIDs.push(source.stat_rate);
      continue;
    }

    if (source.type === "battery") {
      if (source.stat_rate) {
        statIDs.push(source.stat_rate);
      }
      continue;
    }

    // grid source
    if (source.stat_rate) {
      statIDs.push(source.stat_rate);
    }
  }
  statIDs.push(...prefs.device_consumption.map((d) => d.stat_rate));
  statIDs.push(...prefs.device_consumption_water.map((d) => d.stat_rate));
  statIDs.push(...prefs.device_consumption_gas.map((d) => d.stat_rate));

  return statIDs.filter(Boolean) as string[];
};

export const enum CompareMode {
  NONE = "",
  PREVIOUS = "previous",
  YOY = "yoy",
}

// Core groups days and months by the server's calendar. Ask for the picked
// dates there, or a browser time zone ahead or behind adds a day at one end.
const getStatisticsRange = (
  locale: HomeAssistant["locale"],
  config: HomeAssistant["config"],
  period: StatisticPeriod,
  start: Date,
  end?: Date
): [Date, Date | undefined] =>
  period === "5minute" || period === "hour"
    ? [start, end]
    : [
        shiftToServerTimeZone(start, locale, config),
        end && shiftToServerTimeZone(end, locale, config),
      ];

const FIVE_MINUTES_MS = 5 * 60 * 1000;

const expandHourlyPowerStat = (
  stat: StatisticValue,
  maxEnd = stat.end
): StatisticValue[] => {
  const limit = Math.min(stat.end, maxEnd);
  const buckets: StatisticValue[] = [];
  for (
    let bucketStart = stat.start;
    bucketStart < limit;
    bucketStart += FIVE_MINUTES_MS
  ) {
    buckets.push({
      ...stat,
      start: bucketStart,
      end: Math.min(bucketStart + FIVE_MINUTES_MS, limit),
    });
  }
  return buckets;
};

/**
 * Back-fill missing 5-minute power statistics with hourly long-term statistics.
 * When at least one power sensor has 5-minute buckets, hourly entries are split
 * into 5-minute intervals so every series shares aligned bucket midpoints.
 */
export const backfillPowerStatsFromHourly = (
  powerStatIds: string[],
  powerStats: Statistics,
  powerStatsHour: Statistics
): void => {
  if (!Object.keys(powerStatsHour).length) {
    return;
  }

  const hasFiveMinuteStats = powerStatIds.some(
    (powerId) => (powerStats[powerId]?.length ?? 0) > 0
  );

  for (const powerId of powerStatIds) {
    if (!(powerId in powerStatsHour)) {
      continue;
    }

    const powerStatHour = powerStatsHour[powerId];
    const existing = powerStats[powerId];

    if (existing?.length) {
      const firstStart = existing[0].start;
      const backfilled: StatisticValue[] = [];
      for (const powerStat of powerStatHour) {
        if (powerStat.start >= firstStart) {
          break;
        }
        backfilled.push(...expandHourlyPowerStat(powerStat, firstStart));
      }
      powerStats[powerId] = [...backfilled, ...existing];
    } else {
      powerStats[powerId] = hasFiveMinuteStats
        ? powerStatHour.flatMap((stat) => expandHourlyPowerStat(stat))
        : powerStatHour;
    }
  }
};

const getEnergyData = async (
  options: EnergyCollectionOptions,
  prefs: EnergyPreferences,
  start: Date,
  end?: Date,
  compare?: CompareMode
): Promise<EnergyData> => {
  const { callWS, entities, states, locale, config } = options;
  const info = await getEnergyInfo(callWS);

  let co2SignalEntity: string | undefined;
  for (const entity of Object.values(entities)) {
    if (entity.platform !== "co2signal") {
      continue;
    }

    // The integration offers 2 entities. We want the % one.
    const co2State = getEntityState(states, entity.entity_id);
    if (!co2State || co2State.attributes.unit_of_measurement !== "%") {
      continue;
    }

    co2SignalEntity = co2State.entity_id;
    break;
  }

  const consumptionStatIDs: string[] = [];
  for (const source of prefs.energy_sources) {
    if (source.type === "grid" && source.stat_energy_from) {
      consumptionStatIDs.push(source.stat_energy_from);
    }
  }
  const energyStatIds = getReferencedStatisticIds(prefs, info, [
    "grid",
    "solar",
    "home",
    "battery",
    "gas",
    "heat",
    "device",
  ]);
  const powerStatIds = getReferencedStatisticIdsPower(prefs);
  const waterStatIds = getReferencedStatisticIds(prefs, info, ["water"]);

  const allStatIDs = [...energyStatIds, ...waterStatIds, ...powerStatIds];

  const dayDifference = differenceInDays(end || new Date(), start);

  const period = getSuggestedPeriod(start, end);
  const finePeriod = getSuggestedPeriod(start, end, true);
  const [periodStart, periodEnd] = getStatisticsRange(
    locale,
    config,
    period,
    start,
    end
  );
  const [finePeriodStart, finePeriodEnd] = getStatisticsRange(
    locale,
    config,
    finePeriod,
    start,
    end
  );

  const statsMetadata: Record<string, StatisticsMetaData> = {};
  const statsMetadataArray = allStatIDs.length
    ? await getStatisticMetadata(callWS, allStatIDs)
    : [];

  if (allStatIDs.length) {
    statsMetadataArray.forEach((x) => {
      statsMetadata[x.statistic_id] = x;
    });
  }

  const gasUnit = getEnergyGasUnit(states, config, prefs, statsMetadata);
  const gasIsVolume = VOLUME_UNITS.includes(gasUnit as any);
  // Everything else on the dashboard is kWh, so gas in another energy unit is
  // fetched separately.
  const gasIsOtherEnergy =
    ENERGY_UNITS.includes(gasUnit as any) && gasUnit !== "kWh";
  const gasEnergyStatIds = gasIsOtherEnergy
    ? [
        ...new Set([
          ...(energySourcesByType(prefs).gas ?? []).map(
            (source) => source.stat_energy_from
          ),
          ...prefs.device_consumption_gas.map(
            (device) => device.stat_consumption
          ),
        ]),
      ]
    : [];
  const gasEnergyUnits: StatisticsUnitConfiguration = {
    energy: gasIsOtherEnergy
      ? (gasUnit as (typeof ENERGY_UNITS)[number])
      : undefined,
  };

  const energyUnits: StatisticsUnitConfiguration = {
    energy: "kWh",
    volume: gasIsVolume
      ? (gasUnit as (typeof VOLUME_UNITS)[number])
      : undefined,
  };
  const powerUnits: StatisticsUnitConfiguration = {
    power: "kW",
  };
  const waterUnit = getEnergyWaterUnit(states, config, prefs, statsMetadata);
  const waterUnits: StatisticsUnitConfiguration = {
    volume: waterUnit,
  };

  const _energyStats: Statistics | Promise<Statistics> = energyStatIds.length
    ? fetchStatistics(
        callWS,
        periodStart,
        periodEnd,
        energyStatIds,
        period,
        energyUnits,
        ["change"]
      )
    : {};
  const _gasEnergyStats: Statistics | Promise<Statistics> =
    gasEnergyStatIds.length
      ? fetchStatistics(
          callWS,
          periodStart,
          periodEnd,
          gasEnergyStatIds,
          period,
          gasEnergyUnits,
          ["change"]
        )
      : {};
  const _powerStats: Statistics | Promise<Statistics> = powerStatIds.length
    ? fetchStatistics(
        callWS,
        finePeriodStart,
        finePeriodEnd,
        powerStatIds,
        finePeriod,
        powerUnits,
        ["mean"]
      )
    : {};
  // If power stats 5 minute data is selected, then also fetch hourly data which
  // will be used to back-fill any missing data points in the 5 minute data when
  // the requested range is beyond the limit of short term statistics.
  const _powerStatsHour: Statistics | Promise<Statistics> =
    powerStatIds.length && finePeriod === "5minute"
      ? fetchStatistics(callWS, start, end, powerStatIds, "hour", powerUnits, [
          "mean",
        ])
      : {};

  const _waterStats: Statistics | Promise<Statistics> = waterStatIds.length
    ? fetchStatistics(
        callWS,
        periodStart,
        periodEnd,
        waterStatIds,
        period,
        waterUnits,
        ["change"]
      )
    : {};

  let statsCompare;
  let startCompare;
  let endCompare;
  let periodStartCompare;
  let periodEndCompare;
  let _energyStatsCompare: Statistics | Promise<Statistics> = {};
  let _waterStatsCompare: Statistics | Promise<Statistics> = {};
  let _gasEnergyStatsCompare: Statistics | Promise<Statistics> = {};
  if (compare) {
    if (compare === CompareMode.PREVIOUS) {
      if (
        (calcDateProperty(
          start,
          isFirstDayOfMonth,
          locale,
          config
        ) as boolean) &&
        (calcDateProperty(
          end || new Date(),
          isLastDayOfMonth,
          locale,
          config
        ) as boolean)
      ) {
        // When comparing a month (or multiple), we want to start at the beginning of the month
        startCompare = calcDate(
          start,
          addMonths,
          locale,
          config,
          -(calcDateDifferenceProperty(
            end || new Date(),
            start,
            differenceInMonths,
            locale,
            config
          ) as number) - 1
        );
      } else {
        startCompare = calcDate(
          start,
          addDays,
          locale,
          config,
          (dayDifference + 1) * -1
        );
      }
      endCompare = addMilliseconds(start, -1);
    } else if (compare === CompareMode.YOY) {
      startCompare = calcDate(start, addYears, locale, config, -1);
      endCompare = calcDate(end!, addYears, locale, config, -1);
    }
    [periodStartCompare, periodEndCompare] = getStatisticsRange(
      locale,
      config,
      period,
      startCompare,
      endCompare
    );
    if (energyStatIds.length) {
      _energyStatsCompare = fetchStatistics(
        callWS,
        periodStartCompare,
        periodEndCompare,
        energyStatIds,
        period,
        energyUnits,
        ["change"]
      );
    }
    if (gasEnergyStatIds.length) {
      _gasEnergyStatsCompare = fetchStatistics(
        callWS,
        periodStartCompare,
        periodEndCompare,
        gasEnergyStatIds,
        period,
        gasEnergyUnits,
        ["change"]
      );
    }
    if (waterStatIds.length) {
      _waterStatsCompare = fetchStatistics(
        callWS,
        periodStartCompare,
        periodEndCompare,
        waterStatIds,
        period,
        waterUnits,
        ["change"]
      );
    }
  }

  let _fossilEnergyConsumption: undefined | Promise<FossilEnergyConsumption>;
  let _fossilEnergyConsumptionCompare:
    undefined | Promise<FossilEnergyConsumption>;
  if (co2SignalEntity !== undefined) {
    _fossilEnergyConsumption = getFossilEnergyConsumption(
      callWS,
      periodStart,
      consumptionStatIDs,
      co2SignalEntity,
      periodEnd,
      period
    );
    if (compare) {
      _fossilEnergyConsumptionCompare = getFossilEnergyConsumption(
        callWS,
        periodStartCompare,
        consumptionStatIDs,
        co2SignalEntity,
        periodEndCompare,
        period
      );
    }
  }

  const [
    energyStats,
    gasEnergyStats,
    powerStats,
    powerStatsHour,
    waterStats,
    energyStatsCompare,
    gasEnergyStatsCompare,
    waterStatsCompare,
    fossilEnergyConsumption,
    fossilEnergyConsumptionCompare,
  ] = await Promise.all([
    _energyStats,
    _gasEnergyStats,
    _powerStats,
    _powerStatsHour,
    _waterStats,
    _energyStatsCompare,
    _gasEnergyStatsCompare,
    _waterStatsCompare,
    _fossilEnergyConsumption,
    _fossilEnergyConsumptionCompare,
  ]);

  // Back-fill any missing power statistics from hourly data if present
  backfillPowerStatsFromHourly(powerStatIds, powerStats, powerStatsHour);

  const stats = {
    ...energyStats,
    ...gasEnergyStats,
    ...waterStats,
    ...powerStats,
  };
  if (compare) {
    statsCompare = {
      ...energyStatsCompare,
      ...gasEnergyStatsCompare,
      ...waterStatsCompare,
    };
  }

  const data: EnergyData = {
    start,
    end,
    startCompare,
    endCompare,
    compareMode: compare,
    info,
    prefs,
    stats,
    statsMetadata,
    statsCompare,
    co2SignalEntity,
    fossilEnergyConsumption,
    fossilEnergyConsumptionCompare,
    waterUnit,
    gasUnit,
  };

  return data;
};

export interface EnergyCollection extends Omit<
  Collection<EnergyData>,
  "state"
> {
  readonly state: EnergyData | undefined;
  start: Date;
  end?: Date;
  compare?: CompareMode;
  combineSources?: boolean;
  prefs?: EnergyPreferences;
  /** Calls back each time the preferences are fetched, before their data. */
  subscribePrefs(listener: () => void): () => void;
  /** Calls back when the current load fails, so nothing waits on it. */
  subscribeErrors(listener: () => void): () => void;
  clearPrefs(): void;
  setPeriod(newStart: Date, newEnd?: Date): void;
  setCompare(compare: CompareMode): void;
  setCombineSources(combine: boolean): void;
  setDefaultCombineSources(combine: boolean): void;
  isActive(): boolean;
  _refreshTimeout?: number;
  _updatePeriodTimeout?: number;
  _active: number;
}

const clearEnergyCollectionPreferences = (
  connection: Connection,
  panelUrl: string
) => {
  energyCollectionKeys.forEach((key) => {
    const energyCollection = findEnergyDataCollection(
      connection,
      panelUrl,
      key
    );
    if (energyCollection) {
      energyCollection.clearPrefs();
      if (energyCollection.isActive()) {
        energyCollection.refresh();
      }
    }
  });
};

const scheduleHourlyRefresh = (collection: EnergyCollection) => {
  if (collection._refreshTimeout !== undefined) {
    window.clearTimeout(collection._refreshTimeout);
  }

  if (collection._active && (!collection.end || collection.end > new Date())) {
    // The stats are created every hour
    // Schedule a refresh for 20 minutes past the hour
    // If the end is larger than the current time.
    const nextFetch = new Date();
    if (nextFetch.getMinutes() >= 20) {
      nextFetch.setHours(nextFetch.getHours() + 1);
    }
    nextFetch.setMinutes(20, 0, 0);

    collection._refreshTimeout = window.setTimeout(
      () => collection.refresh(),
      nextFetch.getTime() - Date.now()
    );
  }
};

const convertCollectionKeyToConnection = (
  panelUrl: string,
  collectionKey: string | undefined
): [string, string | undefined] => {
  let key = "_energy";
  if (collectionKey) {
    validateEnergyCollectionKey(collectionKey);
    key = `_${collectionKey}`;
  } else if (panelUrl) {
    const defaultKey = ENERGY_COLLECTION_KEY_PREFIX + panelUrl;
    key = `_${defaultKey}`;
    collectionKey = defaultKey;
  }
  return [key, collectionKey];
};

const findEnergyDataCollection = (
  connection: Connection,
  panelUrl: string,
  collectionKey: string | undefined
): EnergyCollection | undefined => {
  // Lookup the connection key and default key name
  const [key, _collectionKey] = convertCollectionKeyToConnection(
    panelUrl,
    collectionKey
  );
  return (connection as any)[key];
};

// The last-picked preset is remembered per energy collection, so each dashboard
// reopens on its own default period. Derived from the connection key so the read
// and write sides cannot drift apart.
export const getEnergyDefaultPeriodStorageKey = (
  panelUrl: string,
  collectionKey?: string
): string => {
  const [key] = convertCollectionKeyToConnection(panelUrl, collectionKey);
  return `energy-default-period-${key}`;
};

export const getEnergyCombineSourcesStorageKey = (
  panelUrl: string,
  collectionKey?: string
): string => {
  const [key] = convertCollectionKeyToConnection(panelUrl, collectionKey);
  return `energy-combine-sources-${key}`;
};

export const hasCombinableEnergySources = (
  prefs: EnergyPreferences,
  types?: EnergySource["type"][]
): boolean => {
  const sources = types
    ? prefs.energy_sources.filter((source) => types.includes(source.type))
    : prefs.energy_sources;
  return new Set(sources.map((source) => source.type)).size < sources.length;
};

// When today's first hourly statistic becomes available (01:00 in the
// configured timezone). Rolling the statistics view over at midnight would
// show an empty graph.
export const getEnergyFirstStatisticAt = (
  now: Date,
  locale: HomeAssistant["locale"],
  config: HomeAssistant["config"]
): Date => addHours(calcDate(now, startOfDay, locale, config), 1);

// The statistics Energy view shows yesterday until 01:00 so the graph is not
// empty. The real-time "Now" view never does this — it has live data.
export const shouldFallbackEnergyPeriodToYesterday = (
  midnightRollover: boolean,
  now: Date,
  locale: HomeAssistant["locale"],
  config: HomeAssistant["config"]
): boolean =>
  !midnightRollover &&
  now.getTime() < getEnergyFirstStatisticAt(now, locale, config).getTime();

// Live day used while a rollover timer is scheduled (today, or the hour-0
// yesterday fallback). Custom dates do not use this. If the user already
// picked today during hour 0, keep today rather than snapping back.
export const getEnergyLiveDayPeriod = (
  midnightRollover: boolean,
  now: Date,
  locale: HomeAssistant["locale"],
  config: HomeAssistant["config"],
  currentStart: Date
): { start: Date; end: Date } => {
  const todayStart = calcDate(now, startOfDay, locale, config);
  if (
    shouldFallbackEnergyPeriodToYesterday(
      midnightRollover,
      now,
      locale,
      config
    ) &&
    currentStart.getTime() !== todayStart.getTime()
  ) {
    const yesterday = calcDate(now, addDays, locale, config, -1);
    return {
      start: calcDate(yesterday, startOfDay, locale, config),
      end: calcDate(yesterday, endOfDay, locale, config),
    };
  }
  return {
    start: todayStart,
    end: calcDate(now, endOfDay, locale, config),
  };
};

// When does the collection's day period need to roll over to the next day?
// With `midnightRollover` (the real-time "Now" view) it rolls over right at
// midnight. Otherwise it waits an hour, until the new day's first hourly
// statistic exists — rolling over at midnight would show an empty graph.
// Pass `periodStart` when the collection is on a specific day: hour-0
// yesterday (and any older stale live day) must wake at today 01:00, not
// tomorrow 01:00. Keep tomorrow 01:00 only when the user already picked today.
export const getNextEnergyPeriodStart = (
  midnightRollover: boolean,
  now: Date,
  locale: HomeAssistant["locale"],
  config: HomeAssistant["config"],
  periodStart?: Date
): Date => {
  const todayStart = calcDate(now, startOfDay, locale, config);
  if (
    periodStart &&
    shouldFallbackEnergyPeriodToYesterday(
      midnightRollover,
      now,
      locale,
      config
    ) &&
    periodStart.getTime() !== todayStart.getTime()
  ) {
    return getEnergyFirstStatisticAt(now, locale, config);
  }
  // Next midnight in the configured zone, not browser-local addDays, so a
  // DST transition cannot skip a server-tz day.
  const nextMidnight = addMilliseconds(
    calcDate(now, endOfDay, locale, config),
    1
  );
  return midnightRollover ? nextMidnight : addHours(nextMidnight, 1);
};

export interface EnergyCollectionOptions {
  callWS: HomeAssistant["callWS"];
  entities: HomeAssistant["entities"];
  states: EntityStatesLookup;
  locale: HomeAssistant["locale"];
  config: HomeAssistant["config"];
  // Picks the default collection when `key` is not set.
  panelUrl: string;
  key?: string;
  prefs?: EnergyPreferences;
  // The real-time "Now" view opts in to rolling its day period over at
  // midnight rather than an hour later (it shows live data, so it always
  // tracks today and never falls back to yesterday in the first hour).
  midnightRollover?: boolean;
}

export const getEnergyDataCollection = (
  connection: Connection,
  options: EnergyCollectionOptions
): EnergyCollection => {
  const { callWS, locale, config, panelUrl } = options;
  const [key, collectionKey] = convertCollectionKeyToConnection(
    panelUrl,
    options.key
  );
  const existingCollection: EnergyCollection | undefined = (connection as any)[
    key
  ];
  if (existingCollection) {
    return existingCollection;
  }

  const midnightRollover = options.midnightRollover ?? false;

  energyCollectionKeys.add(collectionKey);

  // Set start to start of today if we have data for today, otherwise yesterday.
  // The real-time "Now" view always tracks today; it shows live data even
  // before today's first statistic exists, so it never falls back to yesterday.
  const initialNow = new Date();
  const preferredPeriod =
    (localStorage.getItem(
      getEnergyDefaultPeriodStorageKey(panelUrl, options.key)
    ) as DateRange) || "today";
  const period =
    preferredPeriod === "today" &&
    shouldFallbackEnergyPeriodToYesterday(
      midnightRollover,
      initialNow,
      locale,
      config
    )
      ? "yesterday"
      : preferredPeriod;

  const [initialStart, initialEnd] = calcDateRange(locale, config, period);
  const combineSourcesStorageKey = getEnergyCombineSourcesStorageKey(
    panelUrl,
    options.key
  );
  const storedCombineSources = localStorage.getItem(combineSourcesStorageKey);
  // True while tracking today (or hour-0 yesterday), rather than a custom range.
  let followLiveDay = preferredPeriod === "today";

  let revision = 0;
  let pendingRevision: number | undefined;
  let selectionRevision = 0;
  let publishedSelectionRevision: number | undefined;
  let subscriptionId = 0;
  let store = createStore<EnergyData>();
  const prefsListeners = new Set<() => void>();
  const errorListeners = new Set<() => void>();

  const refresh = async (): Promise<void> => {
    const requestRevision = ++revision;
    pendingRevision = requestRevision;
    const requestSelectionRevision = selectionRevision;
    const { start, end, compare } = collection;
    let prefs = collection.prefs;
    let data: EnergyData;
    let prefsNotFound = false;
    try {
      if (!prefs) {
        try {
          prefs = await getEnergyPreferences(callWS);
          // Preferences are independent of the selected period and comparison.
          collection.prefs = prefs;
          prefsListeners.forEach((listener) => listener());
        } catch (err: any) {
          if (err.code !== "not_found") {
            throw err;
          }
          prefs = EMPTY_PREFERENCES;
          prefsNotFound = true;
        }
      }

      if (!prefsNotFound && requestRevision === revision) {
        scheduleHourlyRefresh(collection);
      }
      data = prefsNotFound
        ? ({ prefs, start, end } as EnergyData)
        : await getEnergyData(options, prefs, start, end, compare);
    } catch (err) {
      if (requestRevision === revision) {
        errorListeners.forEach((listener) => listener());
        throw err;
      }
      return;
    } finally {
      if (pendingRevision === requestRevision) {
        pendingRevision = undefined;
      }
    }

    if (requestRevision !== revision) {
      return;
    }
    publishedSelectionRevision = requestSelectionRevision;
    store.setState(withCombineSources(data), true);
  };

  // Use the collection's subscription lifecycle, but publish explicitly so an
  // obsolete fetch cannot overwrite its store or notify its subscribers.
  const baseCollection = getCollection<EnergyData>(
    connection,
    key,
    undefined,
    async (_connection, subscribedStore) => {
      const currentSubscriptionId = ++subscriptionId;
      if (store.state !== undefined) {
        subscribedStore.setState(store.state, true);
      }
      store = subscribedStore;
      // Lifecycle callers do not await refreshes. Keep errors available to
      // explicit refresh() callers without creating unhandled rejections here.
      const refreshOnReady = () => refresh().catch(() => undefined);
      connection.addEventListener("ready", refreshOnReady);
      refreshOnReady();
      return () => {
        connection.removeEventListener("ready", refreshOnReady);
        if (currentSubscriptionId === subscriptionId) {
          revision++;
        }
      };
    }
  );
  const applyLiveDayPeriod = (now: Date): boolean => {
    const live = getEnergyLiveDayPeriod(
      midnightRollover,
      now,
      locale,
      config,
      collection.start
    );
    const changed =
      collection.start.getTime() !== live.start.getTime() ||
      collection.end?.getTime() !== live.end.getTime();
    if (changed) {
      revision++;
      selectionRevision++;
    }
    collection.start = live.start;
    collection.end = live.end;
    return changed;
  };

  const clearUpdatePeriodTimeout = () => {
    if (collection._updatePeriodTimeout !== undefined) {
      window.clearTimeout(collection._updatePeriodTimeout);
      collection._updatePeriodTimeout = undefined;
    }
  };

  const scheduleUpdatePeriod = () => {
    clearUpdatePeriodTimeout();
    const scheduledAt = new Date();
    collection._updatePeriodTimeout = window.setTimeout(
      () => {
        if (applyLiveDayPeriod(new Date())) {
          collection.refresh();
        }
        scheduleUpdatePeriod();
      },
      Math.max(
        0,
        getNextEnergyPeriodStart(
          midnightRollover,
          scheduledAt,
          locale,
          config,
          collection.start
        ).getTime() - scheduledAt.getTime()
      )
    );
  };

  const subscribe = (subscriber: (data: EnergyData) => void) => {
    // Catch up before subscribing so the first fetch uses the live day.
    if (followLiveDay) {
      applyLiveDayPeriod(new Date());
      scheduleUpdatePeriod();
    }

    const unsub = baseCollection.subscribe((data) => {
      // A newly attached card can receive cached state while a new period loads.
      if (publishedSelectionRevision === selectionRevision) {
        subscriber(data);
      }
    });
    collection._active++;

    // Cold subscriptions already start a refresh. During the unsubscribe
    // grace period, fetch only if neither data nor a request is current.
    if (
      (store.state === undefined ||
        publishedSelectionRevision !== selectionRevision) &&
      pendingRevision !== revision
    ) {
      collection.refresh().catch(() => undefined);
    }

    if (collection._refreshTimeout === undefined) {
      scheduleHourlyRefresh(collection);
    }

    return () => {
      collection._active--;
      if (collection._active < 1) {
        if (collection._refreshTimeout !== undefined) {
          window.clearTimeout(collection._refreshTimeout);
          collection._refreshTimeout = undefined;
        }
        clearUpdatePeriodTimeout();
      }
      unsub();
    };
  };

  // The setting only applies while a source type is configured twice, so it
  // cannot leave cards split once there is nothing left to combine.
  const withCombineSources = (data: EnergyData): EnergyData => ({
    ...data,
    combineSources: hasCombinableEnergySources(data.prefs)
      ? collection.combineSources
      : undefined,
  });

  // Display-only: re-publish the current data instead of fetching it again.
  const applyCombineSources = (combine: boolean) => {
    collection.combineSources = combine;
    if (store.state) {
      store.setState(withCombineSources(store.state), true);
    }
  };

  const collection: EnergyCollection = {
    get state() {
      return store.state;
    },
    refresh,
    subscribe,
    start: calcDate(initialStart, startOfDay, locale, config),
    end: calcDate(initialEnd, endOfDay, locale, config),
    combineSources:
      storedCombineSources === "true"
        ? true
        : storedCombineSources === "false"
          ? false
          : undefined,
    prefs: options.prefs,
    _active: 0,
    isActive: () => !!collection._active,
    subscribePrefs(listener) {
      prefsListeners.add(listener);

      return () => {
        prefsListeners.delete(listener);
      };
    },
    subscribeErrors(listener) {
      errorListeners.add(listener);

      return () => {
        errorListeners.delete(listener);
      };
    },
    clearPrefs() {
      revision++;
      selectionRevision++;
      collection.prefs = undefined;
    },
    setPeriod(newStart: Date, newEnd?: Date) {
      if (
        collection.start.getTime() !== newStart.getTime() ||
        collection.end?.getTime() !== newEnd?.getTime()
      ) {
        revision++;
        selectionRevision++;
      }
      clearUpdatePeriodTimeout();
      collection.start = newStart;
      collection.end = newEnd;
      const periodNow = new Date();
      followLiveDay =
        collection.start.getTime() ===
          calcDate(periodNow, startOfDay, locale, config).getTime() &&
        collection.end?.getTime() ===
          calcDate(periodNow, endOfDay, locale, config).getTime();
      if (followLiveDay) {
        scheduleUpdatePeriod();
      }
    },
    setCompare(compare: CompareMode) {
      if (collection.compare !== compare) {
        revision++;
        selectionRevision++;
        collection.compare = compare;
      }
    },
    setCombineSources(combine: boolean) {
      applyCombineSources(combine);
      localStorage.setItem(combineSourcesStorageKey, String(combine));
    },
    setDefaultCombineSources(combine: boolean) {
      if (collection.combineSources === undefined) {
        applyCombineSources(combine);
      }
    },
  };
  // Custom cards also access the Energy collection directly on the connection.
  (connection as any)[key] = collection;
  return collection;
};

export const getEnergySolarForecasts = (callWS: HomeAssistant["callWS"]) =>
  callWS<EnergySolarForecasts>({
    type: "energy/solar_forecast",
  });

const energyGasUnitClass = ["volume", "energy"] as const;
export type EnergyGasUnitClass = (typeof energyGasUnitClass)[number];

export const getEnergyGasUnitClass = (
  prefs: EnergyPreferences,
  excludeSource?: string,
  statisticsMetaData: Record<string, StatisticsMetaData> = {},
  excludeFrom?: "source" | "device"
): EnergyGasUnitClass | undefined => {
  for (const source of prefs.energy_sources) {
    if (source.type !== "gas") {
      continue;
    }
    if (
      excludeSource &&
      excludeSource === source.stat_energy_from &&
      excludeFrom !== "device"
    ) {
      continue;
    }
    const statisticIdWithMeta = statisticsMetaData[source.stat_energy_from];
    if (
      energyGasUnitClass.includes(
        statisticIdWithMeta?.unit_class as EnergyGasUnitClass
      )
    ) {
      return statisticIdWithMeta.unit_class as EnergyGasUnitClass;
    }
  }
  for (const device of prefs.device_consumption_gas) {
    if (
      excludeSource &&
      excludeSource === device.stat_consumption &&
      excludeFrom !== "source"
    ) {
      continue;
    }
    const unitClass = statisticsMetaData[device.stat_consumption]?.unit_class;
    if (energyGasUnitClass.includes(unitClass as EnergyGasUnitClass)) {
      return unitClass as EnergyGasUnitClass;
    }
  }
  return undefined;
};

const getEnergyGasUnit = (
  states: EntityStatesLookup,
  config: HomeAssistant["config"],
  prefs: EnergyPreferences,
  statisticsMetaData: Record<string, StatisticsMetaData> = {}
): string => {
  const gasStatIds = [
    ...prefs.energy_sources.flatMap((s) =>
      s.type === "gas" ? [s.stat_energy_from] : []
    ),
    ...prefs.device_consumption_gas.map((d) => d.stat_consumption),
  ];
  const units = gasStatIds.map((id) =>
    getDisplayUnit(states, id, statisticsMetaData[id])
  );

  const unitClass = getEnergyGasUnitClass(prefs, undefined, statisticsMetaData);
  if (unitClass === "energy") {
    // A gas statistic that is also a grid, solar, battery or device statistic
    // is read by those charts in kWh, so keep kWh to not mislabel the values.
    const kWhStatIds = new Set([
      ...prefs.device_consumption.map((device) => device.stat_consumption),
      ...prefs.device_consumption_heat.map((device) => device.stat_consumption),
      ...prefs.energy_sources.flatMap((source) => {
        if (source.type === "solar" || source.type === "heat") {
          return [source.stat_energy_from];
        }
        if (source.type === "home") {
          return [source.stat_energy_to];
        }
        if (source.type === "battery") {
          const { charge, discharge } = getBatteryEnergyStatIds(source);
          return [...discharge, ...charge];
        }
        if (source.type === "grid") {
          return [source.stat_energy_from, source.stat_energy_to].filter(
            (id): id is string => id !== null
          );
        }
        return [];
      }),
    ]);
    const isSharedWithKWh = gasStatIds.some((id) => kWhStatIds.has(id));
    const first = units[0];
    if (
      !isSharedWithKWh &&
      ENERGY_UNITS.includes(first as any) &&
      units.every((u) => u === first)
    ) {
      return first as (typeof ENERGY_UNITS)[number];
    }
    return "kWh";
  }

  if (units.length) {
    const first = units[0];
    if (
      VOLUME_UNITS.includes(first as any) &&
      units.every((u) => u === first)
    ) {
      return first as (typeof VOLUME_UNITS)[number];
    }
  }

  return config.unit_system.length === "km" ? "m³" : "ft³";
};

const getEnergyWaterUnit = (
  states: EntityStatesLookup,
  config: HomeAssistant["config"],
  prefs: EnergyPreferences,
  statisticsMetaData: Record<string, StatisticsMetaData>
): (typeof VOLUME_UNITS)[number] => {
  const units = prefs.energy_sources
    .filter((s) => s.type === "water")
    .map((s) =>
      getDisplayUnit(
        states,
        s.stat_energy_from,
        statisticsMetaData[s.stat_energy_from]
      )
    );
  if (units.length) {
    const first = units[0];
    if (
      VOLUME_UNITS.includes(first as any) &&
      units.every((u) => u === first)
    ) {
      return first as (typeof VOLUME_UNITS)[number];
    }
  }

  return config.unit_system.length === "km" ? "L" : "gal";
};

export const energyStatisticHelpUrl =
  "/docs/energy/faq/#troubleshooting-missing-entities";

export interface EnergySumData {
  to_grid?: Record<number, number>;
  from_grid?: Record<number, number>;
  to_battery?: Record<number, number>;
  from_battery?: Record<number, number>;
  solar?: Record<number, number>;
  home?: Record<number, number>;
  // Set together, only when a battery has direction statistics
  grid_to_battery?: Record<number, number>;
  solar_to_battery?: Record<number, number>;
  battery_to_home?: Record<number, number>;
  battery_to_grid?: Record<number, number>;
  // Charge and discharge of the batteries configured with totals
  to_battery_totals?: Record<number, number>;
  from_battery_totals?: Record<number, number>;
  total: {
    to_grid?: number;
    from_grid?: number;
    to_battery?: number;
    from_battery?: number;
    solar?: number;
    home?: number;
    grid_to_battery?: number;
    solar_to_battery?: number;
    battery_to_home?: number;
    battery_to_grid?: number;
    to_battery_totals?: number;
    from_battery_totals?: number;
  };
  timestamps: number[];
}

export interface EnergyConsumptionData {
  used_total: Record<number, number>;
  grid_to_battery: Record<number, number>;
  battery_to_grid: Record<number, number>;
  solar_to_battery: Record<number, number>;
  solar_to_grid: Record<number, number>;
  used_solar: Record<number, number>;
  used_grid: Record<number, number>;
  used_battery: Record<number, number>;
  total: {
    used_total: number;
    grid_to_battery: number;
    battery_to_grid: number;
    solar_to_battery: number;
    solar_to_grid: number;
    used_solar: number;
    used_grid: number;
    used_battery: number;
  };
}

export const getSummedData = memoizeOne(
  (
    data: EnergyData
  ): { summedData: EnergySumData; compareSummedData?: EnergySumData } => {
    const summedData = getSummedDataPartial(data);
    const compareSummedData = data.statsCompare
      ? getSummedDataPartial(data, true)
      : undefined;
    return { summedData, compareSummedData };
  }
);

const getSummedDataPartial = (
  data: EnergyData,
  compare?: boolean
): EnergySumData => {
  const statIds: Partial<
    Record<Exclude<keyof EnergySumData, "total" | "timestamps">, string[]>
  > = {};
  const batteries: BatterySourceTypeEnergyPreference[] = [];

  for (const source of data.prefs.energy_sources) {
    if (source.type === "solar") {
      if (statIds.solar) {
        statIds.solar.push(source.stat_energy_from);
      } else {
        statIds.solar = [source.stat_energy_from];
      }
      continue;
    }

    if (source.type === "home") {
      statIds.home = [source.stat_energy_to];
      continue;
    }

    if (source.type === "battery") {
      batteries.push(source);
      const { charge, discharge } = getBatteryEnergyStatIds(source);
      if (statIds.to_battery) {
        statIds.to_battery.push(...charge);
        statIds.from_battery!.push(...discharge);
      } else {
        statIds.to_battery = [...charge];
        statIds.from_battery = [...discharge];
      }
      continue;
    }

    if (source.type !== "grid") {
      continue;
    }

    // grid source
    if (source.stat_energy_from) {
      if (statIds.from_grid) {
        statIds.from_grid.push(source.stat_energy_from);
      } else {
        statIds.from_grid = [source.stat_energy_from];
      }
    }
    if (source.stat_energy_to) {
      if (statIds.to_grid) {
        statIds.to_grid.push(source.stat_energy_to);
      } else {
        statIds.to_grid = [source.stat_energy_to];
      }
    }
  }

  if (batteries.some(isBatteryDirections)) {
    for (const key of BATTERY_FLOW_KEYS) {
      statIds[key] = batteries.flatMap(
        (battery) => getBatteryFlowStatIds(battery)?.[key] ?? []
      );
    }
    const totalsBatteries = batteries.filter(
      (battery) => !isBatteryDirections(battery)
    );
    statIds.to_battery_totals = totalsBatteries.flatMap(
      (battery) => getBatteryEnergyStatIds(battery).charge
    );
    statIds.from_battery_totals = totalsBatteries.flatMap(
      (battery) => getBatteryEnergyStatIds(battery).discharge
    );
  }

  const summedData: EnergySumData = { total: {}, timestamps: [] };
  const timestamps = new Set<number>();
  Object.entries(statIds).forEach(([key, subStatIds]) => {
    const totalStats: Record<number, number> = {};
    let sum = 0;
    subStatIds!.forEach((id) => {
      const stats = compare ? data.statsCompare?.[id] : data.stats[id];
      if (!stats) {
        return;
      }
      stats.forEach((stat) => {
        if (stat.change === null || stat.change === undefined) {
          return;
        }
        const val = stat.change;
        sum += val;
        totalStats[stat.start] =
          stat.start in totalStats ? totalStats[stat.start] + val : val;
        timestamps.add(stat.start);
      });
    });
    summedData[key] = totalStats;
    summedData.total[key] = sum;
  });

  summedData.timestamps = Array.from(timestamps).sort();

  return summedData;
};

export const computeConsumptionData = memoizeOne(
  (
    data: EnergySumData,
    compareData?: EnergySumData
  ): {
    consumption: EnergyConsumptionData;
    compareConsumption?: EnergyConsumptionData;
  } => {
    const consumption = computeConsumptionDataPartial(data);
    const compareConsumption = compareData
      ? computeConsumptionDataPartial(compareData)
      : undefined;
    return { consumption, compareConsumption };
  }
);

const computeConsumptionDataPartial = (
  data: EnergySumData
): EnergyConsumptionData => {
  const outData: EnergyConsumptionData = {
    used_total: {},
    grid_to_battery: {},
    battery_to_grid: {},
    solar_to_battery: {},
    solar_to_grid: {},
    used_solar: {},
    used_grid: {},
    used_battery: {},
    total: {
      used_total: 0,
      grid_to_battery: 0,
      battery_to_grid: 0,
      solar_to_battery: 0,
      solar_to_grid: 0,
      used_solar: 0,
      used_grid: 0,
      used_battery: 0,
    },
  };

  const measured = BATTERY_FLOW_KEYS.some((key) => data[key]);
  const fromGrid = data.from_grid;
  const toGrid = data.to_grid;
  const solarData = data.solar;
  const toBattery = measured ? data.to_battery_totals : data.to_battery;
  const fromBattery = measured ? data.from_battery_totals : data.from_battery;
  const total = outData.total;

  data.timestamps.forEach((t) => {
    const homeUsed = data.home?.[t];
    const hasHome = homeUsed !== undefined && homeUsed !== null;
    const {
      grid_to_battery,
      battery_to_grid,
      used_solar,
      used_grid,
      used_battery,
      used_total,
      solar_to_battery,
      solar_to_grid,
    } = computeConsumptionSingle(
      {
        from_grid: fromGrid && (fromGrid[t] ?? 0),
        to_grid: toGrid && (toGrid[t] ?? 0),
        solar: solarData && (solarData[t] ?? 0),
        to_battery: toBattery && (toBattery[t] ?? 0),
        from_battery: fromBattery && (fromBattery[t] ?? 0),
      },
      measured
        ? {
            measured: {
              grid_to_battery: data.grid_to_battery?.[t] ?? 0,
              solar_to_battery: data.solar_to_battery?.[t] ?? 0,
              battery_to_home: data.battery_to_home?.[t] ?? 0,
              battery_to_grid: data.battery_to_grid?.[t] ?? 0,
            },
          }
        : undefined
    );

    const usedTotal = hasHome ? Math.max(homeUsed, 0) : used_total;
    outData.used_total[t] = usedTotal;
    total.used_total += usedTotal;
    outData.used_grid![t] = used_grid;
    total.used_grid += used_grid;
    outData.used_solar![t] = used_solar;
    total.used_solar += used_solar;
    outData.used_battery![t] = used_battery;
    total.used_battery += used_battery;
    outData.grid_to_battery[t] = grid_to_battery;
    total.grid_to_battery += grid_to_battery;
    outData.battery_to_grid![t] = battery_to_grid;
    total.battery_to_grid += battery_to_grid;
    outData.solar_to_battery[t] = solar_to_battery;
    total.solar_to_battery += solar_to_battery;
    outData.solar_to_grid[t] = solar_to_grid;
    total.solar_to_grid += solar_to_grid;
  });

  return outData;
};

interface ConsumptionInput {
  from_grid: number | undefined;
  to_grid: number | undefined;
  solar: number | undefined;
  to_battery: number | undefined;
  from_battery: number | undefined;
}

interface ConsumptionResult {
  grid_to_battery: number;
  battery_to_grid: number;
  solar_to_battery: number;
  solar_to_grid: number;
  used_solar: number;
  used_grid: number;
  used_battery: number;
  used_total: number;
}

const inferConsumption = (
  data: ConsumptionInput,
  usedTotal?: number
): ConsumptionResult => {
  let to_grid = Math.max(data.to_grid || 0, 0);
  let to_battery = Math.max(data.to_battery || 0, 0);
  let solar = Math.max(data.solar || 0, 0);
  let from_grid = Math.max(data.from_grid || 0, 0);
  let from_battery = Math.max(data.from_battery || 0, 0);

  const used_total =
    usedTotal ??
    (from_grid || 0) +
      (solar || 0) +
      (from_battery || 0) -
      (to_grid || 0) -
      (to_battery || 0);

  let grid_to_battery = 0;

  let used_total_remaining = Math.max(used_total, 0);
  // Consumption Priority
  // Solar -> Battery_In
  // Solar -> Grid_Out
  // Battery_Out -> Grid_Out
  // Grid_In -> Battery_In
  // Solar -> Consumption
  // Battery_Out -> Consumption
  // Grid_In -> Consumption

  // If we have more grid_in than consumption, the excess must be charging the battery
  // This must be accounted for before filling the battery from solar, or else the grid
  // input could be stranded with nowhere to go.
  const excess_grid_in_after_consumption = Math.max(
    0,
    Math.min(to_battery, from_grid - used_total_remaining)
  );
  grid_to_battery += excess_grid_in_after_consumption;
  to_battery -= excess_grid_in_after_consumption;
  from_grid -= excess_grid_in_after_consumption;

  // Fill the remainder of the battery input from solar
  // Solar -> Battery_In
  const solar_to_battery = Math.min(solar, to_battery);
  to_battery -= solar_to_battery;
  solar -= solar_to_battery;

  // Solar -> Grid_Out
  const solar_to_grid = Math.min(solar, to_grid);
  to_grid -= solar_to_grid;
  solar -= solar_to_grid;

  // Battery_Out -> Grid_Out
  const battery_to_grid = Math.min(from_battery, to_grid);
  from_battery -= battery_to_grid;

  // Grid_In -> Battery_In (second pass)
  const grid_to_battery_2 = Math.min(from_grid, to_battery);
  grid_to_battery += grid_to_battery_2;
  from_grid -= grid_to_battery_2;

  // Solar -> Consumption
  const used_solar = Math.min(used_total_remaining, solar);
  used_total_remaining -= used_solar;

  // Battery_Out -> Consumption
  const used_battery = Math.min(from_battery, used_total_remaining);
  used_total_remaining -= used_battery;

  // Grid_In -> Consumption
  const used_grid = Math.min(used_total_remaining, from_grid);

  return {
    used_solar,
    used_grid,
    used_battery,
    used_total,
    grid_to_battery,
    battery_to_grid,
    solar_to_battery,
    solar_to_grid,
  };
};

export type MeasuredBatteryFlows = Record<
  (typeof BATTERY_FLOW_KEYS)[number],
  number | undefined
>;

/**
 * Splits the energy or power of one period into flows. Batteries with
 * direction statistics pass them in `measured`, and `to_battery` and
 * `from_battery` then only hold the batteries configured with totals.
 * Measured flows are kept as they are; only the rest is estimated. Leave a
 * meter undefined when it isn't configured, rather than 0.
 */
export const computeConsumptionSingle = (
  data: ConsumptionInput,
  options?: { measured?: MeasuredBatteryFlows; used_total?: number }
): ConsumptionResult => {
  const measured = options?.measured;
  if (!measured) {
    return inferConsumption(data, options?.used_total);
  }
  const clamp = (value: number | undefined) => Math.max(value || 0, 0);
  const gridToBattery = clamp(measured.grid_to_battery);
  const solarToBattery = clamp(measured.solar_to_battery);
  const batteryToHome = clamp(measured.battery_to_home);
  const batteryToGrid = clamp(measured.battery_to_grid);
  const fromGrid = clamp(data.from_grid);
  const toGrid = clamp(data.to_grid);
  const solar = clamp(data.solar);
  // A flow without a configured meter never passed one, so it stays out of
  // the home load
  const metered = (meter: number | undefined, flow: number) =>
    meter === undefined ? 0 : flow;
  const toBattery =
    clamp(data.to_battery) +
    metered(data.from_grid, gridToBattery) +
    metered(data.solar, solarToBattery);
  const fromBattery =
    clamp(data.from_battery) +
    batteryToHome +
    metered(data.to_grid, batteryToGrid);
  const usedTotal =
    options.used_total ?? fromGrid + solar + fromBattery - toGrid - toBattery;

  // Only what the measured flows leave over is estimated
  const inferred = inferConsumption(
    {
      from_grid: Math.max(fromGrid - gridToBattery, 0),
      to_grid: Math.max(toGrid - batteryToGrid, 0),
      solar: Math.max(solar - solarToBattery, 0),
      to_battery: data.to_battery,
      from_battery: data.from_battery,
    },
    Math.max(usedTotal - batteryToHome, 0)
  );
  return {
    ...inferred,
    grid_to_battery: inferred.grid_to_battery + gridToBattery,
    solar_to_battery: inferred.solar_to_battery + solarToBattery,
    battery_to_grid: inferred.battery_to_grid + batteryToGrid,
    used_battery: inferred.used_battery + batteryToHome,
    used_total: usedTotal,
  };
};

export const formatConsumptionShort = (
  locale: HomeAssistant["locale"],
  consumption: number | null,
  unit: string,
  targetUnit?: string,
  displayPrecision?: number
): string => {
  const units = ["Wh", "kWh", "MWh", "GWh", "TWh"];
  let pickedUnit = unit;
  let val = consumption || 0;
  let targetUnitIndex = -1;
  if (targetUnit) {
    targetUnitIndex = units.findIndex((u) => u === targetUnit);
  }
  let unitIndex = units.findIndex((u) => u === unit);
  if (unitIndex >= 0) {
    while (
      targetUnitIndex > -1
        ? targetUnitIndex < unitIndex
        : Math.abs(val) < 1 && unitIndex > 0
    ) {
      val *= 1000;
      unitIndex--;
    }
    while (
      targetUnitIndex > -1
        ? targetUnitIndex > unitIndex
        : Math.abs(val) >= 1000 && unitIndex < units.length - 1
    ) {
      val /= 1000;
      unitIndex++;
    }
    pickedUnit = units[unitIndex];
  }
  const formatOptions: Intl.NumberFormatOptions =
    displayPrecision !== undefined && pickedUnit === unit
      ? {
          minimumFractionDigits: displayPrecision,
          maximumFractionDigits: displayPrecision,
        }
      : { maximumFractionDigits: shortFractionDigits(val) };
  return formatNumberWithUnit(val, pickedUnit, locale, formatOptions);
};

const shortFractionDigits = (value: number): number => {
  const absValue = Math.abs(value);
  if (absValue < 10) {
    return 2;
  }
  if (absValue < 100) {
    return 1;
  }
  return 0;
};

export const calculateSolarConsumedGauge = (
  hasBattery: boolean,
  data: EnergySumData
): number | undefined => {
  if (!data.total.solar) {
    return undefined;
  }
  const { consumption, compareConsumption: _ } = computeConsumptionData(
    data,
    undefined
  );
  if (!hasBattery) {
    const solarProduction = data.total.solar;
    return (consumption.total.used_solar / solarProduction) * 100;
  }

  let solarConsumed = 0;
  let solarReturned = 0;
  const batteryLifo: { type: "solar" | "grid"; value: number }[] = [];

  // Here we will attempt to track consumed solar energy, as it routes through the battery and ultimately to consumption or grid.
  // At each timestamp we will track energy added to the battery (and its source), and we will drain this in Last-in/First-out order.
  // Energy leaving the battery when the stack is empty will just be ignored, as we cannot determine where it came from.
  // This is likely energy stored during a previous period.

  data.timestamps.forEach((t) => {
    solarConsumed += consumption.used_solar[t] ?? 0;
    solarReturned += consumption.solar_to_grid[t] ?? 0;

    if (consumption.grid_to_battery[t]) {
      batteryLifo.push({
        type: "grid",
        value: consumption.grid_to_battery[t],
      });
    }
    if (consumption.solar_to_battery[t]) {
      batteryLifo.push({
        type: "solar",
        value: consumption.solar_to_battery[t],
      });
    }

    let batteryToGrid = consumption.battery_to_grid[t] ?? 0;
    let usedBattery = consumption.used_battery[t] ?? 0;

    const drainBattery = function (amount: number): {
      energy: number;
      type: "solar" | "grid";
    } {
      const lastLifo = batteryLifo[batteryLifo.length - 1];
      const type = lastLifo.type;
      if (amount >= lastLifo.value) {
        const energy = lastLifo.value;
        batteryLifo.pop();
        return { energy, type };
      }
      lastLifo.value -= amount;
      return { energy: amount, type };
    };

    while (usedBattery > 0 && batteryLifo.length) {
      const { energy, type } = drainBattery(usedBattery);
      if (type === "solar") {
        solarConsumed += energy;
      }
      usedBattery -= energy;
    }

    while (batteryToGrid > 0 && batteryLifo.length) {
      const { energy, type } = drainBattery(batteryToGrid);
      if (type === "solar") {
        solarReturned += energy;
      }
      batteryToGrid -= energy;
    }
  });

  const totalProduction = solarConsumed + solarReturned;
  const hasSolarProduction = !!totalProduction;
  if (hasSolarProduction) {
    return (solarConsumed / totalProduction) * 100;
  }
  return undefined;
};

/**
 * Conversion factors from each flow rate unit to L/min.
 * All HA-supported UnitOfVolumeFlowRate values are covered.
 *
 *   m³/h   → 1000/60 = 16.6667 L/min
 *   m³/min → 1000     L/min
 *   m³/s   → 60000    L/min
 *   ft³/min→ 28.3168  L/min
 *   L/h    → 1/60     L/min
 *   L/min  → 1        L/min
 *   L/s    → 60       L/min
 *   gal/h  → 3.78541/60 L/min
 *   gal/min→ 3.78541  L/min
 *   gal/d  → 3.78541/1440 L/min
 *   mL/s   → 0.06     L/min
 */

/** Exact number of liters in one US gallon */
const LITERS_PER_GALLON = 3.785411784;

export const FLOW_RATE_TO_LMIN: Record<string, number> = {
  "m³/h": 1000 / 60,
  "m³/min": 1000,
  "m³/s": 60000,
  "ft³/min": 28.316846592,
  "L/h": 1 / 60,
  "L/min": 1,
  "L/s": 60,
  "gal/h": LITERS_PER_GALLON / 60,
  "gal/min": LITERS_PER_GALLON,
  "gal/d": LITERS_PER_GALLON / 1440,
  "mL/s": 60 / 1000,
};

/**
 * Get current flow rate from an entity state, converted to L/min.
 * @returns Flow rate in L/min, or undefined if unavailable/invalid.
 */
export const getFlowRateFromState = (
  stateObj?: HassEntityState
): number | undefined => {
  if (!stateObj) {
    return undefined;
  }
  const value = parseFloat(stateObj.state);
  if (isNaN(value)) {
    return undefined;
  }
  const unit = stateObj.attributes.unit_of_measurement;
  const factor = unit ? FLOW_RATE_TO_LMIN[unit] : undefined;
  if (factor === undefined) {
    // Unknown unit – return raw value as-is (best effort)
    return value;
  }
  return value * factor;
};

/**
 * Compute the total flow rate across all energy sources of a given type.
 * Used by gas and water total badges.
 */
export const computeTotalFlowRate = (
  sourceType: "gas" | "water",
  prefs: EnergyPreferences,
  states: EntityStatesLookup
): { value: number; unit: string } => {
  let targetUnit: string | undefined;
  let totalFlow = 0;

  prefs.energy_sources.forEach((source) => {
    if (source.type !== sourceType || !source.stat_rate) {
      return;
    }

    const stateObj = getEntityState(states, source.stat_rate);
    if (!stateObj) {
      return;
    }

    let rawValue = parseFloat(stateObj.state);
    if (isNaN(rawValue)) {
      return;
    }

    if (rawValue < 0) {
      rawValue = 0;
    }

    const entityUnit = stateObj.attributes.unit_of_measurement;
    if (!entityUnit) {
      return;
    }

    if (targetUnit === undefined) {
      targetUnit = entityUnit;
      totalFlow += rawValue;
      return;
    }

    if (entityUnit === targetUnit) {
      totalFlow += rawValue;
      return;
    }

    const sourceFactor = FLOW_RATE_TO_LMIN[entityUnit];
    const targetFactor = FLOW_RATE_TO_LMIN[targetUnit];

    if (sourceFactor !== undefined && targetFactor !== undefined) {
      totalFlow += (rawValue * sourceFactor) / targetFactor;
    } else {
      totalFlow += rawValue;
    }
  });

  return {
    value: Math.max(0, totalFlow),
    unit: targetUnit ?? "",
  };
};

/**
 * Format a flow rate value (in L/min) to a human-readable string using
 * the preferred unit system: metric → L/min, imperial → gal/min.
 */
export const formatFlowRateShort = (
  hassLocale: HomeAssistant["locale"],
  lengthUnitSystem: string,
  litersPerMin: number
): string => {
  const isMetric = lengthUnitSystem === "km";
  if (isMetric) {
    return formatNumberWithUnit(litersPerMin, "L/min", hassLocale, {
      maximumFractionDigits: 1,
    });
  }
  const galPerMin = litersPerMin / LITERS_PER_GALLON;
  return formatNumberWithUnit(galPerMin, "gal/min", hassLocale, {
    maximumFractionDigits: 1,
  });
};

export type WaterGasResource = "water" | "gas";

/** The device categories stored as `device_consumption_<resource>`. */
export type DeviceResource = WaterGasResource | "heat";

/** The device categories the device graphs can show. */
export type DeviceConsumptionResource = "electricity" | DeviceResource;

export const getWaterGasHeatDevicesKey = (resource: DeviceResource) =>
  `device_consumption_${resource}` as const;

export const getWaterGasHeatDevices = (
  prefs: EnergyPreferences,
  resource: DeviceResource
): DeviceConsumptionEnergyPreference[] =>
  prefs[getWaterGasHeatDevicesKey(resource)];

export const getFlowRateUnit = (
  resource: WaterGasResource,
  prefs: EnergyPreferences,
  states: EntityStatesLookup
): string | undefined => {
  const ids = [
    ...prefs.energy_sources.flatMap((s) =>
      s.type === resource && s.stat_rate ? [s.stat_rate] : []
    ),
    ...getWaterGasHeatDevices(prefs, resource).flatMap((d) =>
      d.stat_rate ? [d.stat_rate] : []
    ),
  ];
  for (const id of ids) {
    const unit = getEntityState(states, id)?.attributes.unit_of_measurement;
    if (unit) {
      return unit;
    }
  }
  return undefined;
};

export const getFlowRateInUnit = (
  stateObj: HassEntityState | undefined,
  unit: string
): number | undefined => {
  const value = getFlowRateFromState(stateObj);
  const factor = FLOW_RATE_TO_LMIN[unit];
  return value === undefined || factor === undefined ? value : value / factor;
};

/**
 * Get current power value from entity state, normalized to watts (W)
 * @param stateObj - The entity state object to get power value from
 * @returns Power value in W (watts), or undefined if entity not found or invalid
 */
export const getPowerFromState = (
  stateObj: HassEntityState | undefined
): number | undefined => {
  if (!stateObj) {
    return undefined;
  }
  const value = parseFloat(stateObj.state);
  if (isNaN(value)) {
    return undefined;
  }

  return normalizeValueBySIPrefix(
    value,
    stateObj.attributes.unit_of_measurement
  );
};

/**
 * Format power value in watts (W) to a short string with the appropriate unit
 * @param locale - The locale to format the number with
 * @param powerWatts - The power value in watts (W)
 * @returns A string with the formatted power value and unit
 */
export const formatPowerShort = (
  locale: HomeAssistant["locale"],
  powerWatts: number
): string => {
  const units = ["W", "kW", "MW", "GW", "TW"];
  let unitIndex = 0;
  let value = powerWatts;

  // Scale the unit to the appropriate power of 1000
  while (Math.abs(value) >= 1000 && unitIndex < units.length - 1) {
    value /= 1000;
    unitIndex++;
  }

  return formatNumberWithUnit(value, units[unitIndex], locale, {
    // For watts, show no decimals. For kW and above, always show 3 decimals.
    maximumFractionDigits: units[unitIndex] === "W" ? 0 : 3,
  });
};

export function getSuggestedPeriod(
  start: Date,
  end?: Date,
  fine = false
): "5minute" | "hour" | "day" | "month" {
  const dayDifference = differenceInDays(end || new Date(), start);

  if (fine) {
    return dayDifference > 64 ? "day" : dayDifference > 8 ? "hour" : "5minute";
  }
  return isFirstDayOfMonth(start) &&
    (!end || isLastDayOfMonth(end)) &&
    dayDifference > 35
    ? "month"
    : dayDifference > 2
      ? "day"
      : "hour";
}

export const downloadEnergyData = (
  energyData: EnergyCollection,
  currency: string
) => {
  const { state } = energyData;
  if (!energyData.prefs || !state?.stats) {
    return;
  }

  const gasUnit = state.gasUnit;
  const electricUnit = "kWh";

  const energy_sources = energyData.prefs.energy_sources;
  const device_consumption = energyData.prefs.device_consumption;
  const device_consumption_water = energyData.prefs.device_consumption_water;
  const device_consumption_gas = energyData.prefs.device_consumption_gas;
  const device_consumption_heat = energyData.prefs.device_consumption_heat;
  const stats = state.stats;

  interface CsvRow {
    id: string;
    type: string;
    unit: string;
    data: StatisticValue[];
  }
  const rows: CsvRow[] = [];

  const processCsvRow = function (
    id: string,
    type: string,
    unit: string,
    data: StatisticValue[]
  ) {
    rows.push({ id, type, unit, data });
  };

  const processStat = function (stat: string, type: string, unit: string) {
    if (!stats[stat]) {
      return;
    }

    processCsvRow(stat, type, unit, stats[stat]);
  };

  const printCategory = function (
    type: string,
    statIds: string[],
    unit: string,
    costType?: string,
    costStatIds?: string[]
  ) {
    if (statIds.length) {
      statIds.forEach((stat) => processStat(stat, type, unit));
      if (costType && costStatIds) {
        costStatIds.forEach((stat) => processStat(stat, costType, currency));
      }
    }
  };

  const grid_consumptions: string[] = [];
  const grid_productions: string[] = [];
  const grid_consumptions_cost: string[] = [];
  const grid_productions_cost: string[] = [];
  energy_sources
    .filter((s) => s.type === "grid")
    .forEach((source) => {
      const gridSource = source as GridSourceTypeEnergyPreference;
      if (gridSource.stat_energy_from) {
        grid_consumptions.push(gridSource.stat_energy_from);
        const importCostId =
          gridSource.stat_cost ||
          state.info.cost_sensors[gridSource.stat_energy_from];
        if (importCostId) {
          grid_consumptions_cost.push(importCostId);
        }
      }
      if (gridSource.stat_energy_to) {
        grid_productions.push(gridSource.stat_energy_to);
        const exportCostId =
          gridSource.stat_compensation ||
          state.info.cost_sensors[gridSource.stat_energy_to];
        if (exportCostId) {
          grid_productions_cost.push(exportCostId);
        }
      }
    });

  printCategory(
    "grid_consumption",
    grid_consumptions,
    electricUnit,
    "grid_consumption_cost",
    grid_consumptions_cost
  );
  printCategory(
    "grid_return",
    grid_productions,
    electricUnit,
    "grid_return_compensation",
    grid_productions_cost
  );

  const batteries = energy_sources.filter(
    (s): s is BatterySourceTypeEnergyPreference => s.type === "battery"
  );
  const battery_ins: string[] = [];
  const battery_outs: string[] = [];
  const battery_flows: Record<keyof BatteryFlowStatIds, string[]> = {
    grid_to_battery: [],
    solar_to_battery: [],
    battery_to_home: [],
    battery_to_grid: [],
  };
  batteries.forEach((source) => {
    const flows = getBatteryFlowStatIds(source);
    if (!flows) {
      const { charge, discharge } = getBatteryEnergyStatIds(source);
      battery_ins.push(...charge);
      battery_outs.push(...discharge);
      return;
    }
    BATTERY_FLOW_KEYS.forEach((key) => {
      if (flows[key]) {
        battery_flows[key].push(flows[key]);
      }
    });
  });

  printCategory("battery_in", battery_ins, electricUnit);
  printCategory("battery_out", battery_outs, electricUnit);
  printCategory(
    "battery_in_from_grid",
    battery_flows.grid_to_battery,
    electricUnit
  );
  printCategory(
    "battery_in_from_solar",
    battery_flows.solar_to_battery,
    electricUnit
  );
  printCategory(
    "battery_out_to_home",
    battery_flows.battery_to_home,
    electricUnit
  );
  printCategory(
    "battery_out_to_grid",
    battery_flows.battery_to_grid,
    electricUnit
  );

  const solar_productions: string[] = [];
  energy_sources
    .filter((s) => s.type === "solar")
    .forEach((source) => {
      source = source as SolarSourceTypeEnergyPreference;
      solar_productions.push(source.stat_energy_from);
    });

  printCategory("solar_production", solar_productions, electricUnit);

  const home_consumptions: string[] = [];
  energy_sources
    .filter((s) => s.type === "home")
    .forEach((source) => {
      source = source as HomeSourceTypeEnergyPreference;
      home_consumptions.push(source.stat_energy_to);
    });

  printCategory("home_consumption", home_consumptions, electricUnit);

  const gas_consumptions: string[] = [];
  const gas_consumptions_cost: string[] = [];
  energy_sources
    .filter((s) => s.type === "gas")
    .forEach((source) => {
      source = source as GasSourceTypeEnergyPreference;
      const statId = source.stat_energy_from;
      gas_consumptions.push(statId);
      const costId = source.stat_cost || state.info.cost_sensors[statId];
      if (costId) {
        gas_consumptions_cost.push(costId);
      }
    });

  printCategory(
    "gas_consumption",
    gas_consumptions,
    gasUnit,
    "gas_consumption_cost",
    gas_consumptions_cost
  );

  const heat_consumptions: string[] = [];
  const heat_consumptions_cost: string[] = [];
  energy_sources
    .filter((s) => s.type === "heat")
    .forEach((source) => {
      source = source as HeatSourceTypeEnergyPreference;
      const statId = source.stat_energy_from;
      heat_consumptions.push(statId);
      const costId = source.stat_cost || state.info.cost_sensors[statId];
      if (costId) {
        heat_consumptions_cost.push(costId);
      }
    });

  printCategory(
    "heat_consumption",
    heat_consumptions,
    "kWh",
    "heat_consumption_cost",
    heat_consumptions_cost
  );

  const water_consumptions: string[] = [];
  const water_consumptions_cost: string[] = [];
  energy_sources
    .filter((s) => s.type === "water")
    .forEach((source) => {
      source = source as WaterSourceTypeEnergyPreference;
      const statId = source.stat_energy_from;
      water_consumptions.push(statId);
      const costId = source.stat_cost || state.info.cost_sensors[statId];
      if (costId) {
        water_consumptions_cost.push(costId);
      }
    });

  printCategory(
    "water_consumption",
    water_consumptions,
    state.waterUnit,
    "water_consumption_cost",
    water_consumptions_cost
  );

  const devices: string[] = [];
  device_consumption.forEach((source) => {
    source = source as DeviceConsumptionEnergyPreference;
    devices.push(source.stat_consumption);
  });

  printCategory("device_consumption", devices, electricUnit);

  if (device_consumption_water) {
    const waterDevices: string[] = [];
    device_consumption_water.forEach((source) => {
      source = source as DeviceConsumptionEnergyPreference;
      waterDevices.push(source.stat_consumption);
    });

    printCategory("device_consumption_water", waterDevices, state.waterUnit);
  }

  if (device_consumption_gas) {
    const gasDevices: string[] = [];
    device_consumption_gas.forEach((source) => {
      source = source as DeviceConsumptionEnergyPreference;
      gasDevices.push(source.stat_consumption);
    });

    printCategory("device_consumption_gas", gasDevices, state.gasUnit);
  }

  printCategory(
    "device_consumption_heat",
    device_consumption_heat.map((device) => device.stat_consumption),
    "kWh"
  );

  energyData.prefs.fixed_costs.forEach((fixedCost) => {
    const costId = state.info.fixed_cost_sensors[fixedCost.id];
    if (costId) {
      processStat(costId, `${fixedCost.type}_fixed_cost`, currency);
    }
  });

  const { summedData } = getSummedData(state);
  const { consumption } = computeConsumptionData(summedData, undefined);

  const processConsumptionData = function (
    type: string,
    unit: string,
    data: Record<number, number>
  ) {
    const data2: StatisticValue[] = [];

    Object.entries(data).forEach(([t, value]) => {
      data2.push({
        start: Number(t),
        end: NaN,
        change: value,
      });
    });

    processCsvRow("", type, unit, data2);
  };

  const hasSolar = !!solar_productions.length;
  const hasHome = !!home_consumptions.length;
  const hasBattery = batteries.length > 0;
  const hasGridReturn = !!grid_productions.length;
  const hasGridSource = !!grid_consumptions.length;

  if (hasGridSource) {
    processConsumptionData(
      "calculated_consumed_grid",
      electricUnit,
      consumption.used_grid
    );
    if (hasBattery) {
      processConsumptionData(
        "calculated_grid_to_battery",
        electricUnit,
        consumption.grid_to_battery
      );
    }
  }
  if (hasGridReturn && hasBattery) {
    processConsumptionData(
      "calculated_battery_to_grid",
      electricUnit,
      consumption.battery_to_grid
    );
  }
  if (hasBattery) {
    processConsumptionData(
      "calculated_consumed_battery",
      electricUnit,
      consumption.used_battery
    );
  }

  if (hasSolar) {
    processConsumptionData(
      "calculated_consumed_solar",
      electricUnit,
      consumption.used_solar
    );
    if (hasBattery) {
      processConsumptionData(
        "calculated_solar_to_battery",
        electricUnit,
        consumption.solar_to_battery
      );
    }
    if (hasGridReturn) {
      processConsumptionData(
        "calculated_solar_to_grid",
        electricUnit,
        consumption.solar_to_grid
      );
    }
  }

  if (
    hasHome ||
    (hasGridSource ? 1 : 0) + (hasSolar ? 1 : 0) + (hasBattery ? 1 : 0) > 1
  ) {
    processConsumptionData(
      "calculated_total_consumption",
      electricUnit,
      consumption.used_total
    );
  }

  const timeSet = new Set<number>();
  rows.forEach((row) => {
    row.data.forEach((datapoint) => {
      timeSet.add(datapoint.start);
    });
  });
  const times = Array.from(timeSet).sort();

  const csv: string[] = [
    "entity_id,type,unit," +
      times.map((t) => new Date(t).toISOString()).join(",") +
      "\n",
  ];
  rows.forEach(({ id, type, unit, data }) => {
    let n = 0;
    const row: string[] = [id, type, unit.normalize("NFKD")];
    times.forEach((t) => {
      if (n < data.length && data[n].start === t) {
        row.push((data[n].change ?? "").toString());
        n++;
      } else {
        row.push("");
      }
    });
    csv.push(row.join(",") + "\n");
  });

  const blob = new Blob(csv, {
    type: "text/csv",
  });
  const url = window.URL.createObjectURL(blob);
  fileDownload(url, "energy.csv");
};
