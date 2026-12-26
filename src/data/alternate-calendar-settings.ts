import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { AlternateDateFormat } from "./alternate-calendar";
import { ALTERNATE_CALENDARS } from "./alternate-calendar";
import { saveFrontendUserData, subscribeFrontendUserData } from "./frontend";

/** The user's choice of alternate calendars for the calendar panel. */
export interface AlternateCalendarSettings {
  /** Enabled calendar ids, in menu order */
  calendars: string[];
  format: AlternateDateFormat;
}

/**
 * Read stored user data, which may be missing or written by another version,
 * into settings: offered calendars only, once each, in menu order.
 */
export const normalizeAlternateCalendarSettings = (
  value: unknown
): AlternateCalendarSettings => {
  const data =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const stored = Array.isArray(data.alternate_calendars)
    ? data.alternate_calendars
    : [];
  return {
    calendars: ALTERNATE_CALENDARS.filter((id) => stored.includes(id)),
    format: data.alternate_date_format === "named" ? "named" : "numeric",
  };
};

/** Turn a calendar on or off. */
export const toggleAlternateCalendar = (
  settings: AlternateCalendarSettings,
  calendarId: string
): AlternateCalendarSettings => {
  const enabled = settings.calendars.includes(calendarId);
  return {
    ...settings,
    calendars: ALTERNATE_CALENDARS.filter((id) =>
      id === calendarId ? !enabled : settings.calendars.includes(id)
    ),
  };
};

/** Follow the user's choice, also when another device changes it. */
export const subscribeAlternateCalendarSettings = (
  conn: Connection,
  callback: (settings: AlternateCalendarSettings) => void
): Promise<UnsubscribeFunc> =>
  subscribeFrontendUserData(conn, "calendar", ({ value }) =>
    callback(normalizeAlternateCalendarSettings(value))
  );

export const saveAlternateCalendarSettings = (
  conn: Connection,
  settings: AlternateCalendarSettings
): Promise<void> =>
  saveFrontendUserData(conn, "calendar", {
    alternate_calendars: settings.calendars,
    alternate_date_format: settings.format,
  });
