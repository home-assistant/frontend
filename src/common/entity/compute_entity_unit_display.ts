import type { HassEntityState } from "home-assistant-js-websocket";
import { UNAVAILABLE, UNKNOWN } from "../../data/entity/entity";
import type { HomeAssistantFormatters } from "../../types";
import { DURATION_UNITS } from "../datetime/format_duration";
import { unitFromParts } from "./value_parts";

interface EntityUnitStubConfig {
  entity: string;
  attribute?: string;
  unit?: string;
}

/**
 * Computes the display unit for an entity.
 *
 * @param formatters - Entity formatters
 * @param stateObj - Entity state object
 * @param config - Element configuration
 * @returns Computed entity unit
 */
export const computeEntityUnitDisplay = (
  formatters: HomeAssistantFormatters,
  stateObj: HassEntityState | undefined,
  config: EntityUnitStubConfig
): string => {
  if (
    !stateObj ||
    stateObj.state === UNAVAILABLE ||
    stateObj.state === UNKNOWN ||
    // These durations are formatted with their units, like "1h 30m"
    (!config.attribute &&
      stateObj.attributes.device_class === "duration" &&
      (DURATION_UNITS as readonly (string | undefined)[]).includes(
        stateObj.attributes.unit_of_measurement
      ))
  ) {
    return "";
  }

  // check for an explicitly defined unit in config
  if (config.unit) {
    return config.unit;
  }

  // otherwise derive from the entity's state or attribute
  const parts = config.attribute
    ? formatters.formatEntityAttributeValueToParts(stateObj, config.attribute)
    : formatters.formatEntityStateToParts(stateObj);

  return unitFromParts(parts);
};
