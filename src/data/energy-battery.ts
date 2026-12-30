import type { HassEntityState } from "home-assistant-js-websocket";
import type {
  BatterySourceTypeEnergyPreference,
  EnergyPreferences,
} from "./energy";
import { isBatterySource } from "./energy";

const capacityUnitFactors: Record<string, number> = {
  Wh: 0.001,
  kWh: 1,
  MWh: 1000,
};

export const batteryCapacityUnits = Object.keys(capacityUnitFactors);

export const getBatteryCapacity = (
  source: BatterySourceTypeEnergyPreference,
  states: Record<string, HassEntityState | undefined> | undefined
): number | undefined => {
  let capacity = source.capacity;
  if (source.entity_capacity) {
    const entity = states?.[source.entity_capacity];
    const unit = entity?.attributes.unit_of_measurement;
    const factor =
      unit && Object.prototype.hasOwnProperty.call(capacityUnitFactors, unit)
        ? capacityUnitFactors[unit]
        : undefined;
    capacity = entity && factor ? Number(entity.state) * factor : undefined;
  }
  return capacity != null && Number.isFinite(capacity) && capacity > 0
    ? capacity
    : undefined;
};

/** Return the state of charge sensors of the home batteries in the energy settings. */
export const getHomeBatteryStateOfChargeEntities = (
  prefs: EnergyPreferences | undefined
): Set<string> => {
  const entityIds = new Set<string>();
  for (const source of prefs?.sources ?? []) {
    if (isBatterySource(source) && source.stat_soc) {
      entityIds.add(source.stat_soc);
    }
  }
  return entityIds;
};
