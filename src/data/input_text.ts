import type { HomeAssistant, HomeAssistantApi } from "../types";

export interface InputText {
  id: string;
  name: string;
  icon?: string;
  initial?: string;
  min?: number;
  max?: number;
  pattern?: string;
  mode?: "text" | "password";
  unit_of_measurement?: string;
}

export interface InputTextMutableParams {
  name: string;
  icon: string;
  initial: string;
  min: number;
  max: number;
  pattern: string;
  mode: "text" | "password";
}

export const setValue = (
  callService: HomeAssistant["callService"],
  entity: string,
  value: string
) =>
  callService(entity.split(".", 1)[0], "set_value", {
    value,
    entity_id: entity,
  });

export const fetchInputText = (callWS: HomeAssistantApi["callWS"]) =>
  callWS<InputText[]>({ type: "input_text/list" });

export const createInputText = (
  callWS: HomeAssistantApi["callWS"],
  values: InputTextMutableParams
) =>
  callWS<InputText>({
    type: "input_text/create",
    ...values,
  });

export const updateInputText = (
  callWS: HomeAssistantApi["callWS"],
  id: string,
  updates: Partial<InputTextMutableParams>
) =>
  callWS<InputText>({
    type: "input_text/update",
    input_text_id: id,
    ...updates,
  });

export const deleteInputText = (
  callWS: HomeAssistantApi["callWS"],
  id: string
) =>
  callWS({
    type: "input_text/delete",
    input_text_id: id,
  });
