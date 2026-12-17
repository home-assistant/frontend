import type { HomeAssistantApi } from "../types";

export interface InputBoolean {
  id: string;
  name: string;
  icon?: string;
  initial?: boolean;
}

export interface InputBooleanMutableParams {
  name: string;
  icon: string;
  initial: boolean;
}

export const fetchInputBoolean = (callWS: HomeAssistantApi["callWS"]) =>
  callWS<InputBoolean[]>({ type: "input_boolean/list" });

export const createInputBoolean = (
  callWS: HomeAssistantApi["callWS"],
  values: InputBooleanMutableParams
) =>
  callWS<InputBoolean>({
    type: "input_boolean/create",
    ...values,
  });

export const updateInputBoolean = (
  callWS: HomeAssistantApi["callWS"],
  id: string,
  updates: Partial<InputBooleanMutableParams>
) =>
  callWS<InputBoolean>({
    type: "input_boolean/update",
    input_boolean_id: id,
    ...updates,
  });

export const deleteInputBoolean = (
  callWS: HomeAssistantApi["callWS"],
  id: string
) =>
  callWS({
    type: "input_boolean/delete",
    input_boolean_id: id,
  });
