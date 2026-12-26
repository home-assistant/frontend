import { isBatteryLow } from "../battery_low";

export const batteryStateColorProperty = (
  state: string,
  batteryThreshold?: number | null
): string | undefined => {
  const value = Number(state);
  if (isNaN(value)) {
    return undefined;
  }
  if (isBatteryLow(value, batteryThreshold)) {
    return "--state-sensor-battery-low-color";
  }
  if (value >= 70) {
    return "--state-sensor-battery-high-color";
  }
  return "--state-sensor-battery-medium-color";
};
