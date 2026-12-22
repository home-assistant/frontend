import type { HassEntityState } from "home-assistant-js-websocket";
import type { HomeAssistantApi } from "../types";

export interface InputDateTime {
  id: string;
  name: string;
  icon?: string;
  initial?: string;
  has_time: boolean;
  has_date: boolean;
}

export interface InputDateTimeMutableParams {
  name: string;
  icon: string;
  initial: string;
  has_time: boolean;
  has_date: boolean;
}

export const stateToIsoDateString = (entityState: HassEntityState) =>
  `${entityState.attributes.year || "1970"}-${String(
    entityState.attributes.month || "01"
  ).padStart(2, "0")}-${String(entityState.attributes.day || "01").padStart(
    2,
    "0"
  )}T${String(entityState.attributes.hour || "00").padStart(2, "0")}:${String(
    entityState.attributes.minute || "00"
  ).padStart(2, "0")}:${String(entityState.attributes.second || "00").padStart(
    2,
    "0"
  )}`;

export const setInputDateTimeValue = (
  callService: HomeAssistantApi["callService"],
  entityId: string,
  time: string | undefined = undefined,
  date: string | undefined = undefined
) => {
  const param = { entity_id: entityId, time, date };

  return callService("input_datetime", "set_datetime", param);
};

export const fetchInputDateTime = (callWS: HomeAssistantApi["callWS"]) =>
  callWS<InputDateTime[]>({ type: "input_datetime/list" });

export const createInputDateTime = (
  callWS: HomeAssistantApi["callWS"],
  values: InputDateTimeMutableParams
) =>
  callWS<InputDateTime>({
    type: "input_datetime/create",
    ...values,
  });

export const updateInputDateTime = (
  callWS: HomeAssistantApi["callWS"],
  id: string,
  updates: Partial<InputDateTimeMutableParams>
) =>
  callWS<InputDateTime>({
    type: "input_datetime/update",
    input_datetime_id: id,
    ...updates,
  });

export const deleteInputDateTime = (
  callWS: HomeAssistantApi["callWS"],
  id: string
) =>
  callWS({
    type: "input_datetime/delete",
    input_datetime_id: id,
  });
