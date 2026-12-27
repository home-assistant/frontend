import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import type { HomeAssistant } from "../types";

interface SelectEntityAttributes extends HassEntityStateAttributeBase {
  options: string[];
}

export interface SelectEntity extends HassEntityStateBase {
  attributes: SelectEntityAttributes;
}

export const setSelectOption = (
  callService: HomeAssistant["callService"],
  entity: string,
  option: string
) => callService("select", "select_option", { option }, { entity_id: entity });
