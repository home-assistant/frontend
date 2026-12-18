import type {
  HassEntityStateAttributeBase,
  HassEntityStateBase,
} from "home-assistant-js-websocket";
import type { HomeAssistant, HomeAssistantApi } from "../types";

interface InputSelectEntityAttributes extends HassEntityStateAttributeBase {
  options: string[];
}

export interface InputSelectEntity extends HassEntityStateBase {
  attributes: InputSelectEntityAttributes;
}

export interface InputSelect {
  id: string;
  name: string;
  options: string[];
  icon?: string;
  initial?: string;
}

export interface InputSelectMutableParams {
  name: string;
  icon: string;
  initial: string;
  options: string[];
}

export const setInputSelectOption = (
  callService: HomeAssistant["callService"],
  entity: string,
  option: string
) =>
  callService("input_select", "select_option", {
    option,
    entity_id: entity,
  });

export const fetchInputSelect = (callWS: HomeAssistantApi["callWS"]) =>
  callWS<InputSelect[]>({ type: "input_select/list" });

export const createInputSelect = (
  callWS: HomeAssistantApi["callWS"],
  values: InputSelectMutableParams
) =>
  callWS<InputSelect>({
    type: "input_select/create",
    ...values,
  });

export const updateInputSelect = (
  callWS: HomeAssistantApi["callWS"],
  id: string,
  updates: Partial<InputSelectMutableParams>
) =>
  callWS<InputSelect>({
    type: "input_select/update",
    input_select_id: id,
    ...updates,
  });

export const deleteInputSelect = (
  callWS: HomeAssistantApi["callWS"],
  id: string
) =>
  callWS({
    type: "input_select/delete",
    input_select_id: id,
  });
