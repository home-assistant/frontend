import type { HassEntityState } from "home-assistant-js-websocket";
import type { HomeAssistantFormatters } from "../../types";
import { computeStateDomain } from "./compute_state_domain";
import { getValueAttribute } from "./get_states";

/** Objects and lists of objects, which are shown as YAML. */
export const isStructuredAttributeValue = (value: unknown): boolean =>
  Array.isArray(value)
    ? value.some((item) => item instanceof Object)
    : value instanceof Object;

/**
 * An options-list attribute (effect_list, preset_modes, ...) as text, each
 * option translated through its value attribute, or the main state for lists
 * like hvac_modes. Undefined when the attribute isn't an options list.
 */
export const formatAttributeOptionList = (
  stateObj: HassEntityState,
  attribute: string,
  formatters: HomeAssistantFormatters
): string | undefined => {
  const value = stateObj.attributes[attribute];

  if (!Array.isArray(value)) {
    return undefined;
  }

  const valueAttribute = getValueAttribute(
    computeStateDomain(stateObj),
    attribute
  );

  if (!valueAttribute) {
    return undefined;
  }

  return value
    .map((option) =>
      valueAttribute === "_"
        ? formatters.formatEntityState(stateObj, option)
        : formatters.formatEntityAttributeValue(
            stateObj,
            valueAttribute,
            option
          )
    )
    .join(", ");
};
