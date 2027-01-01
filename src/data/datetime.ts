import { toZonedDate } from "../common/datetime/to-zoned-date";
import type { HomeAssistantApi } from "../types";

export const setDateTimeValue = (
  callService: HomeAssistantApi["callService"],
  entityId: string,
  datetime: Date
) =>
  callService("datetime", "set_value", {
    entity_id: entityId,
    // A TZDate would be sent with its own offset instead of in UTC
    datetime: new Date(datetime.getTime()).toISOString(),
  });

/**
 * Set a datetime that has no value yet. There is no current value to take the
 * missing part from, so nothing is sent until both date and time are filled in.
 */
export const setInitialDateTimeValue = (
  callService: HomeAssistantApi["callService"],
  entityId: string,
  date?: string,
  time?: string,
  timeZone?: string
) => {
  if (!date || !time) {
    return;
  }
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes, seconds] = time.split(":").map(Number);
  // Only used for its time zone, the date and time are set below
  const datetime = toZonedDate(date, timeZone);
  datetime.setFullYear(year, month - 1, day);
  datetime.setHours(hours, minutes, seconds, 0);
  setDateTimeValue(callService, entityId, datetime);
};
