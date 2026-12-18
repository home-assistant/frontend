import type { HomeAssistantApi } from "../types";

export interface InputButton {
  id: string;
  name: string;
  icon?: string;
}

export interface InputButtonMutableParams {
  name: string;
  icon: string;
}

export const fetchInputButton = (callWS: HomeAssistantApi["callWS"]) =>
  callWS<InputButton[]>({ type: "input_button/list" });

export const createInputButton = (
  callWS: HomeAssistantApi["callWS"],
  values: InputButtonMutableParams
) =>
  callWS<InputButton>({
    type: "input_button/create",
    ...values,
  });

export const updateInputButton = (
  callWS: HomeAssistantApi["callWS"],
  id: string,
  updates: Partial<InputButtonMutableParams>
) =>
  callWS<InputButton>({
    type: "input_button/update",
    input_button_id: id,
    ...updates,
  });

export const deleteInputButton = (
  callWS: HomeAssistantApi["callWS"],
  id: string
) =>
  callWS({
    type: "input_button/delete",
    input_button_id: id,
  });
