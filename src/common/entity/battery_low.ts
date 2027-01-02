export const DEFAULT_BATTERY_THRESHOLD = 20;

/** Whether a battery percentage is below the threshold, so 0 never matches. */
export const isBatteryLow = (
  level: number,
  batteryThreshold?: number | null
): boolean => level < (batteryThreshold ?? DEFAULT_BATTERY_THRESHOLD);
