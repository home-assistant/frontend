import type { HomeAssistantApi } from "../types";

export const setDateTimeValue = (
  callService: HomeAssistantApi["callService"],
  entityId: string,
  datetime: Date
) =>
  callService("datetime", "set_value", {
    entity_id: entityId,
    datetime: datetime.toISOString(),
  });

/**
 * Set a datetime that has no value yet. There is no current value to take the
 * missing part from, so nothing is sent until both date and time are filled in.
 */
export const setInitialDateTimeValue = (
  callService: HomeAssistantApi["callService"],
  entityId: string,
  date?: string,
  time?: string
) => {
  if (!date || !time) {
    return;
  }
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes, seconds] = time.split(":").map(Number);
  setDateTimeValue(
    callService,
    entityId,
    new Date(year, month - 1, day, hours, minutes, seconds)
  );
};
