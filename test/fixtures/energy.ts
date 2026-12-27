/**
 * Deterministic fixtures for energy dashboard data processing
 * (getSummedData / computeConsumptionData in src/data/energy.ts).
 *
 * Only the fields those functions read (`prefs.sources`, `stats`,
 * `statsCompare`) are populated with meaningful data.
 */
import type {
  EnergyData,
  EnergyPreferences,
  EnergySource,
} from "../../src/data/energy";
import {
  getBatteryEnergyStatIds,
  isBatterySource,
  isGridSource,
  isHomeSource,
} from "../../src/data/energy";
import { FIXED_EPOCH_MS } from "./history-states";
import { generateStatistics } from "./statistics";

export interface EnergyPreferencesOptions {
  grid?: boolean;
  solar?: boolean;
  battery?: boolean;
  /** A battery measured per direction, after the one with totals */
  batteryDirections?: boolean;
  gas?: boolean;
  water?: boolean;
  heat?: boolean;
}

export const generateEnergyPreferences = (
  options: EnergyPreferencesOptions = {
    grid: true,
    solar: true,
    battery: true,
    gas: true,
    water: true,
  }
): EnergyPreferences => {
  const sources: EnergySource[] = [];
  if (options.grid) {
    sources.push({
      resource: "electricity",
      type: "meter",
      stat_energy_from: "sensor.grid_consumption",
      stat_energy_to: "sensor.grid_return",
      stat_cost: null,
      entity_energy_price: null,
      number_energy_price: null,
      stat_compensation: null,
      entity_energy_price_export: null,
      number_energy_price_export: null,
    });
  }
  if (options.solar) {
    sources.push({
      resource: "electricity",
      type: "production",
      stat_energy_from: "sensor.solar_production",
      config_entry_solar_forecast: null,
    });
  }
  if (options.battery) {
    sources.push({
      resource: "electricity",
      type: "storage",
      stat_energy_from: "sensor.battery_discharge",
      stat_energy_to: "sensor.battery_charge",
    });
  }
  if (options.batteryDirections) {
    sources.push({
      resource: "electricity",
      type: "storage",
      stat_energy_from_grid: "sensor.powerwall_from_grid",
      stat_energy_from_solar: "sensor.powerwall_from_solar",
      stat_energy_to_home: "sensor.powerwall_to_home",
      stat_energy_to_grid: "sensor.powerwall_to_grid",
    });
  }
  if (options.gas) {
    sources.push({
      resource: "gas",
      type: "meter",
      stat_energy_from: "sensor.gas_consumption",
      stat_cost: null,
      entity_energy_price: null,
      number_energy_price: null,
    });
  }
  if (options.water) {
    sources.push({
      resource: "water",
      type: "meter",
      stat_energy_from: "sensor.water_consumption",
      stat_cost: null,
      entity_energy_price: null,
      number_energy_price: null,
    });
  }
  if (options.heat) {
    sources.push({
      resource: "heat",
      type: "meter",
      stat_energy_from: "sensor.heat_consumption",
    });
  }
  return {
    sources: sources,
    devices: [],
    fixed_costs: [],
  };
};

export interface EnergyDataOptions {
  days: number;
  period?: "5minute" | "hour" | "day";
  compare?: boolean;
  prefs?: EnergyPreferences;
  /** Probability a period is missing (creates gaps); 0 for a dense dataset. */
  gapChance?: number;
}

const statisticIdsForPrefs = (prefs: EnergyPreferences): string[] => {
  const ids: string[] = [];
  for (const source of prefs.sources) {
    if (isGridSource(source)) {
      if (source.stat_energy_from) ids.push(source.stat_energy_from);
      if (source.stat_energy_to) ids.push(source.stat_energy_to);
    } else if (isBatterySource(source)) {
      const { charge, discharge } = getBatteryEnergyStatIds(source);
      ids.push(...discharge, ...charge);
    } else if (isHomeSource(source)) {
      ids.push(source.stat_energy_to);
    } else {
      ids.push(source.stat_energy_from);
    }
  }
  return ids;
};

/**
 * Builds an `EnergyData`-shaped object with the fields read by
 * getSummedData/computeConsumptionData. The result is cast from a partial:
 * unrelated fields (info, statsMetadata, units) are stubbed.
 */
export const generateEnergyData = (
  seed: number,
  options: EnergyDataOptions
): EnergyData => {
  const { days, period = "hour", compare = false, gapChance } = options;
  const prefs = options.prefs ?? generateEnergyPreferences();
  const ids = statisticIdsForPrefs(prefs);
  const dayMs = 24 * 60 * 60 * 1000;

  const stats = generateStatistics(seed, {
    ids,
    period,
    days,
    gapChance,
    sumStatistics: true,
  });
  const statsCompare = compare
    ? generateStatistics(seed + 5000, {
        ids,
        period,
        days,
        startMs: FIXED_EPOCH_MS - days * dayMs,
        gapChance,
        sumStatistics: true,
      })
    : ({} as EnergyData["statsCompare"]);

  return {
    start: new Date(FIXED_EPOCH_MS),
    end: new Date(FIXED_EPOCH_MS + days * dayMs),
    prefs,
    info: {
      cost_sensors: {},
      fixed_cost_sensors: {},
      solar_forecast_domains: [],
    },
    stats,
    statsMetadata: {},
    statsCompare,
    units: { electricity: "kWh", gas: "m³", water: "L", heat: "kWh" },
  } as EnergyData;
};
