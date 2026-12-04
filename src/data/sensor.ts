import { parseISO } from "date-fns";
import type { HassEntityState } from "home-assistant-js-websocket";
import { isDate } from "../common/string/is_date";
import { SENSOR_NUMERIC_DEVICE_CLASSES } from "./sensor_entity_constants";
import type { HomeAssistant } from "../types";

export const SENSOR_DEVICE_CLASS_DATE = "date";
export const SENSOR_DEVICE_CLASS_BATTERY = "battery";
export const SENSOR_DEVICE_CLASS_TIMESTAMP = "timestamp";
export const SENSOR_DEVICE_CLASS_TEMPERATURE = "temperature";
export const SENSOR_DEVICE_CLASS_HUMIDITY = "humidity";
export const SENSOR_DEVICE_CLASS_UPTIME = "uptime";

export const SENSOR_TIMESTAMP_DEVICE_CLASSES: (string | undefined)[] = [
  "timestamp",
  "uptime",
];

/** Returns the calendar day of a date sensor as midnight UTC. */
export const parseDateSensorState = (
  stateObj: HassEntityState
): Date | undefined => {
  if (
    stateObj.attributes.device_class !== SENSOR_DEVICE_CLASS_DATE ||
    !isDate(stateObj.state)
  ) {
    return undefined;
  }
  const date = parseISO(`${stateObj.state}T00:00:00Z`);
  return isNaN(date.getTime()) ? undefined : date;
};

export const isNumericSensorDeviceClass = (deviceClass?: string): boolean =>
  deviceClass != null && SENSOR_NUMERIC_DEVICE_CLASSES.includes(deviceClass);

export interface SensorDeviceClassUnits {
  units: string[];
}

export const getSensorDeviceClassConvertibleUnits = (
  callWS: HomeAssistant["callWS"],
  deviceClass: string
): Promise<SensorDeviceClassUnits> =>
  callWS({
    type: "sensor/device_class_convertible_units",
    device_class: deviceClass,
  });
