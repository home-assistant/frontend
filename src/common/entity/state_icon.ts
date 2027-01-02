import type { HassEntityState } from "home-assistant-js-websocket";
import { batterySensorIcon } from "./battery_icon";
import { computeStateDomain } from "./compute_state_domain";
import { updateIcon } from "./update_icon";
import { deviceTrackerIcon } from "./device_tracker_icon";

export const stateIcon = (
  stateObj: HassEntityState,
  state?: string
): string | undefined => {
  const domain = computeStateDomain(stateObj);
  const compareState = state ?? stateObj.state;
  switch (domain) {
    case "binary_sensor":
      if (
        stateObj.attributes.device_class === "battery" &&
        compareState === "on"
      ) {
        return "mdi:battery-alert";
      }
      break;

    case "sensor":
      if (stateObj.attributes.device_class === "battery") {
        return batterySensorIcon(
          compareState,
          stateObj.attributes.battery_threshold
        );
      }
      break;

    case "update":
      return updateIcon(stateObj, compareState);

    case "device_tracker":
      return deviceTrackerIcon(stateObj, compareState);

    case "sun":
      return compareState === "above_horizon"
        ? "mdi:white-balance-sunny"
        : "mdi:weather-night";

    case "input_datetime":
      if (!stateObj.attributes.has_date) {
        return "mdi:clock";
      }
      if (!stateObj.attributes.has_time) {
        return "mdi:calendar";
      }
      break;
  }
  return undefined;
};
