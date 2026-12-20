import type { HomeAssistantApi } from "../types";

export interface InputNumber {
  id: string;
  name: string;
  min: number;
  max: number;
  step: number;
  mode: "box" | "slider";
  icon?: string;
  initial?: number;
  device_class?: string;
  unit_of_measurement?: string;
}

export interface InputNumberMutableParams {
  name: string;
  icon: string;
  initial: number;
  min: number;
  max: number;
  step: number;
  mode: "box" | "slider";
  device_class?: string;
  unit_of_measurement?: string;
}

export const fetchInputNumber = (callWS: HomeAssistantApi["callWS"]) =>
  callWS<InputNumber[]>({ type: "input_number/list" });

export const createInputNumber = (
  callWS: HomeAssistantApi["callWS"],
  values: InputNumberMutableParams
) =>
  callWS<InputNumber>({
    type: "input_number/create",
    ...values,
  });

export const updateInputNumber = (
  callWS: HomeAssistantApi["callWS"],
  id: string,
  updates: Partial<InputNumberMutableParams>
) =>
  callWS<InputNumber>({
    type: "input_number/update",
    input_number_id: id,
    ...updates,
  });

export const deleteInputNumber = (
  callWS: HomeAssistantApi["callWS"],
  id: string
) =>
  callWS({
    type: "input_number/delete",
    input_number_id: id,
  });
