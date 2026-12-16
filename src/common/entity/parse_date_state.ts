import { parseISO } from "date-fns";
import type { HassEntityState } from "home-assistant-js-websocket";
import { SENSOR_DEVICE_CLASS_DATE } from "../../data/sensor";
import { isDate } from "../string/is_date";
import { computeStateDomain } from "./compute_state_domain";

/** Whether the state of the entity is a calendar day without a time. */
export const hasDateState = (stateObj: HassEntityState): boolean => {
  const domain = computeStateDomain(stateObj);
  if (domain === "sensor") {
    return stateObj.attributes.device_class === SENSOR_DEVICE_CLASS_DATE;
  }
  if (domain === "input_datetime") {
    return (
      stateObj.attributes.has_date === true &&
      stateObj.attributes.has_time === false
    );
  }
  return domain === "date";
};

/** Returns the calendar day of an entity with a date state as midnight UTC. */
export const parseDateState = (stateObj: HassEntityState): Date | undefined => {
  if (!hasDateState(stateObj) || !isDate(stateObj.state)) {
    return undefined;
  }
  const date = parseISO(`${stateObj.state}T00:00:00Z`);
  return isNaN(date.getTime()) ? undefined : date;
};
