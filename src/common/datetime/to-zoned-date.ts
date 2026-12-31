import { TZDate } from "@date-fns/tz";

// A datetime is shown in the time zone picked in the user's profile, so its
// parts are read and changed in that time zone too.
export const toZonedDate = (
  value: string | number | Date,
  timeZone?: string
): Date => {
  const date = new Date(value);

  if (!timeZone) {
    return date;
  }

  const zoned = new TZDate(date, timeZone);

  // TZDate is invalid where Intl lacks "longOffset": Chrome before 95, Samsung
  // before 17. Safari (15.4) and Firefox (91) have it at their [legacy] floors.
  // Remove when the [legacy] floors are Chrome 95 and Samsung 17.
  return isNaN(zoned.getHours()) ? date : zoned;
};
