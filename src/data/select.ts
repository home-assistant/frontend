import type {
  HassEntityState,
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import type { HomeAssistant } from "../types";
import { UNKNOWN } from "./entity/entity";

interface SelectEntityAttributes extends HassEntityStateAttributeBase {
  options: string[];
}

export interface SelectEntity extends HassEntityStateBase {
  attributes: SelectEntityAttributes;
}

/**
 * The option to show as selected. An unknown state means that no option is
 * selected, unless the entity has an option with that name.
 */
export const getSelectedOption = (
  stateObj: HassEntityState
): string | undefined =>
  stateObj.state === UNKNOWN && !stateObj.attributes.options?.includes(UNKNOWN)
    ? undefined
    : stateObj.state;

export const setSelectOption = (
  callService: HomeAssistant["callService"],
  entity: string,
  option: string
) => callService("select", "select_option", { option }, { entity_id: entity });
