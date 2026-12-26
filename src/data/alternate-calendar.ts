import { parseCustomDateFormat } from "../common/datetime/format_date";
import type { FrontendLocaleData } from "./translation";
import { DateFormat } from "./translation";

/** Calendars whose dates can be shown next to each day, in menu order. */
export const ALTERNATE_CALENDARS: readonly string[] = [
  "islamic-umalqura",
  "islamic-civil",
  "hebrew",
  "chinese",
  "dangi",
  "persian",
  "indian",
  "ethiopic",
  "coptic",
];

export type AlternateDateFormat = "numeric" | "named";

// Calendars whose month numbers are positions in the year that move with a
// leap month (Hebrew Nisan is 7, or 8 after Adar I), so a number misleads
const NAMED_MONTH_CALENDARS = new Set(["hebrew"]);

/** The date of a day in an alternate calendar, as display strings. */
export interface AlternateDate {
  calendarId: string;
  /** Day of the month, like `17` */
  day: string;
  /**
   * Month as a numeric date writes it: `7`, `6bis` for a Chinese leap month,
   * or a name like `Tevet` for calendars whose month numbers shift (Hebrew)
   */
  month: string;
  /**
   * What the language writes between day and month in numeric dates, like
   * `/`, `.`, or `/` after a right-to-left mark in Arabic
   */
  separator: string;
  /** Month name, like `Rajab` or `Adar II` */
  monthName: string;
  /** Full date, like `Rajab 17, 1448 AH` */
  text: string;
}

const supported = new Map<string, boolean>();

/**
 * Whether the browser can convert to a calendar. Browsers without it, like
 * the formatjs polyfill, resolve the calendar to another one.
 */
export const isCalendarSupported = (calendarId: string): boolean => {
  let result = supported.get(calendarId);
  if (result === undefined) {
    try {
      result =
        new Intl.DateTimeFormat("en", {
          calendar: calendarId,
        }).resolvedOptions().calendar === calendarId;
    } catch (_err) {
      result = false;
    }
    supported.set(calendarId, result);
  }
  return result;
};

/** The offered calendars this browser supports, in menu order. */
export const supportedAlternateCalendars = (): string[] =>
  ALTERNATE_CALENDARS.filter(isCalendarSupported);

/** Name of a calendar in a language, like "Hijri Calendar (Umm al-Qura)". */
export const alternateCalendarName = (
  calendarId: string,
  language: string
): string => {
  try {
    return (
      new Intl.DisplayNames(language, { type: "calendar" }).of(calendarId) ||
      calendarId
    );
  } catch (_err) {
    return calendarId;
  }
};

const FORMAT_OPTIONS = {
  numeric: { day: "numeric", month: "numeric" },
  monthName: { month: "long" },
  text: { dateStyle: "long" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const formatters = new Map<string, Intl.DateTimeFormat>();

const formatter = (
  calendarId: string,
  language: string,
  style: keyof typeof FORMAT_OPTIONS
): Intl.DateTimeFormat => {
  const key = `${calendarId}|${language}|${style}`;
  let result = formatters.get(key);
  if (!result) {
    result = new Intl.DateTimeFormat(language, {
      ...FORMAT_OPTIONS[style],
      calendar: calendarId,
      timeZone: "UTC",
    });
    formatters.set(key, result);
  }
  return result;
};

// Each visible day asks once per render, so keep converted days. The limit
// only stops the cache from growing without end in a long session.
const MAX_CACHED_DATES = 5000;
const dates = new Map<string, AlternateDate>();

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * The date of a `YYYY-MM-DD` day in an alternate calendar, or undefined when
 * the browser does not support the calendar or the day is not valid.
 *
 * Every view gets its dates from here, so a later source for one calendar
 * (such as an integration's own Hijri dates) only needs to change this.
 */
export const alternateDate = (
  day: string,
  calendarId: string,
  language: string
): AlternateDate | undefined => {
  const key = `${day}|${calendarId}|${language}`;
  const cached = dates.get(key);
  if (cached) {
    return cached;
  }
  const match = DAY.exec(day);
  if (!match || !isCalendarSupported(calendarId)) {
    return undefined;
  }
  const [year, month, date] = match.slice(1).map(Number);
  // Noon UTC, formatted in UTC, so no time zone or DST change moves the day
  const instant = new Date(Date.UTC(year, month - 1, date, 12));
  if (
    instant.getUTCFullYear() !== year ||
    instant.getUTCMonth() !== month - 1 ||
    instant.getUTCDate() !== date
  ) {
    return undefined;
  }
  const parts = formatter(calendarId, language, "numeric").formatToParts(
    instant
  );
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((value) => value.type === type)?.value ?? "";
  const dayIndex = parts.findIndex((value) => value.type === "day");
  const monthIndex = parts.findIndex((value) => value.type === "month");
  const separator =
    parts
      .slice(Math.min(dayIndex, monthIndex) + 1, Math.max(dayIndex, monthIndex))
      .find((value) => value.type === "literal")?.value ?? "/";
  const monthName = formatter(calendarId, language, "monthName").format(
    instant
  );
  const result: AlternateDate = {
    calendarId,
    day: part("day"),
    month: NAMED_MONTH_CALENDARS.has(calendarId) ? monthName : part("month"),
    separator,
    monthName,
    text: formatter(calendarId, language, "text").format(instant),
  };
  if (dates.size >= MAX_CACHED_DATES) {
    dates.clear();
  }
  dates.set(key, result);
  return result;
};

const MONTH_CODE = /^M\d/u;

const dayFirstByLanguage = new Map<string, boolean>();

// Whether the language writes the day before the month in numeric dates.
// Undefined is the browser's own locale.
const dayFirstIn = (language: string | undefined): boolean => {
  const key = language ?? "";
  let result = dayFirstByLanguage.get(key);
  if (result === undefined) {
    const types = new Intl.DateTimeFormat(language, {
      day: "numeric",
      month: "numeric",
      timeZone: "UTC",
    })
      .formatToParts(new Date(Date.UTC(2000, 0, 2)))
      .map((value) => value.type);
    result = types.indexOf("day") < types.indexOf("month");
    dayFirstByLanguage.set(key, result);
  }
  return result;
};

// Follows the user's date format, like formatDateNumeric
const dayFirst = (locale: FrontendLocaleData): boolean => {
  switch (locale.date_format) {
    case DateFormat.DMY:
      return true;
    case DateFormat.MDY:
    case DateFormat.YMD:
      return false;
    case DateFormat.system:
      return dayFirstIn(undefined);
    case DateFormat.custom: {
      const tokens = locale.date_format_custom
        ? parseCustomDateFormat(locale.date_format_custom)
        : undefined;
      if (tokens) {
        return (
          tokens.findIndex((token) => token === "D" || token === "DD") <
          tokens.findIndex((token) => token === "M" || token === "MM")
        );
      }
      // A custom format that is missing or not valid falls back to the language
      return dayFirstIn(locale.language);
    }
    default:
      return dayFirstIn(locale.language);
  }
};

/** The short label under a day, like `(17/7)` or `(17 Rajab)`. */
export const formatAlternateLabel = (
  date: AlternateDate,
  format: AlternateDateFormat,
  locale: FrontendLocaleData
): string => {
  // Without a month name in the language, ICU writes a month code like
  // M06bis, so the numbers are clearer
  if (format === "named" && !MONTH_CODE.test(date.monthName)) {
    return `(${date.day} ${date.monthName})`;
  }
  // Months without a number (Hebrew) keep their name
  if (!/^\p{Nd}/u.test(date.month)) {
    return `(${date.day} ${date.month})`;
  }
  // The separator keeps the language's direction mark, so right-to-left
  // languages show the day on the same side as other dates
  return dayFirst(locale)
    ? `(${date.day}${date.separator}${date.month})`
    : `(${date.month}${date.separator}${date.day})`;
};
