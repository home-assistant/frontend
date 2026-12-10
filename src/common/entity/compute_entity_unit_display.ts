import type { HassEntityState } from "home-assistant-js-websocket";
import { UNAVAILABLE, UNKNOWN } from "../../data/entity/entity";
import type { HomeAssistantFormatters } from "../../types";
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
    stateObj.state === UNKNOWN
  ) {
    return "";
  }

  const parts = config.attribute
    ? formatters.formatEntityAttributeValueToParts(stateObj, config.attribute)
    : formatters.formatEntityStateToParts(stateObj);
  const unit = unitFromParts(parts);

  // A duration formatted like "1:30:00" already shows its units
  if (
    !unit &&
    !config.attribute &&
    stateObj.attributes.device_class === "duration"
  ) {
    return "";
  }

  // an explicitly defined unit in config replaces the entity's unit
  return config.unit || unit;
};
