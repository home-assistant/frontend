import {
  mdiFan,
  mdiFire,
  mdiPower,
  mdiSnowflake,
  mdiSunSnowflakeVariant,
  mdiThermostat,
  mdiThermostatAuto,
  mdiWaterPercent,
} from "@mdi/js";
import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";

export const HVAC_MODES = [
  "auto",
  "heat_cool",
  "heat",
  "cool",
  "dry",
  "fan_only",
  "off",
] as const;

export type HvacMode = (typeof HVAC_MODES)[number];

export const CLIMATE_PRESET_NONE = "none";

export type HvacAction =
  | "cooling"
  | "defrosting"
  | "drying"
  | "fan"
  | "heating"
  | "idle"
  | "off"
  | "preheating";

export type ClimateEntity = HassEntityStateBase & {
  attributes: HassEntityStateAttributeBase & {
    hvac_modes: HvacMode[];
    hvac_action?: HvacAction;
    current_temperature?: number;
    min_temp: number;
    max_temp: number;
    temperature?: number;
    target_temp_step?: number;
    target_temp_high?: number;
    target_temp_low?: number;
    humidity?: number;
    current_humidity?: number;
    target_humidity_low?: number;
    target_humidity_high?: number;
    target_humidity_step?: number;
    min_humidity?: number;
    max_humidity?: number;
    fan_mode?: string;
    fan_modes?: string[];
    preset_mode?: string;
    preset_modes?: string[];
    swing_mode?: string;
    swing_modes?: string[];
    swing_horizontal_mode?: string;
    swing_horizontal_modes?: string[];
    aux_heat?: "on" | "off";
  };
};

export { ClimateEntityFeature } from "./feature/climate_entity_feature";

const hvacModeOrdering = HVAC_MODES.reduce(
  (order, mode, index) => {
    order[mode] = index;
    return order;
  },
  {} as Record<HvacMode, number>
);

export const compareClimateHvacModes = (mode1: HvacMode, mode2: HvacMode) =>
  hvacModeOrdering[mode1] - hvacModeOrdering[mode2];

export const CLIMATE_HVAC_ACTION_TO_MODE: Record<HvacAction, HvacMode> = {
  cooling: "cool",
  defrosting: "heat",
  drying: "dry",
  fan: "fan_only",
  heating: "heat",
  idle: "off",
  off: "off",
  preheating: "heat",
};

export const CLIMATE_HVAC_MODE_ICONS: Record<HvacMode, string> = {
  cool: mdiSnowflake,
  dry: mdiWaterPercent,
  fan_only: mdiFan,
  auto: mdiThermostatAuto,
  heat: mdiFire,
  off: mdiPower,
  heat_cool: mdiSunSnowflakeVariant,
};

export const climateHvacModeIcon = (mode: string) =>
  CLIMATE_HVAC_MODE_ICONS[mode] || mdiThermostat;

export type ClimateTarget = "value" | "low" | "high";

/**
 * The targets to change when one target is set. A low or high target that
 * passes the other one pushes it along, so the range never ends up inverted.
 */
export const pushTargetTemperature = (
  current: Partial<Record<ClimateTarget, number>>,
  target: ClimateTarget,
  value: number
): Partial<Record<ClimateTarget, number>> => {
  if (target === "low" && current.high != null && value > current.high) {
    return { low: value, high: value };
  }
  if (target === "high" && current.low != null && value < current.low) {
    return { low: value, high: value };
  }
  return { [target]: value };
};
