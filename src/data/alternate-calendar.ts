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
  namedText: { year: "numeric", month: "long", day: "numeric" },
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

// ICU writes a month code like M11 or M06bis when a language has no month
// names for a calendar
const MONTH_CODE = /^M\d/u;

// A month written as its position in the year, like 06 or 6月, where a
// language has no month names for a calendar
const MONTH_POSITION = /^\p{Nd}+\p{L}?$/u;

// TypeScript's types miss the relatedYear and yearName parts of Chinese
// and Korean dates
const partType = (part: Intl.DateTimeFormatPart): string => part.type;

// The Gregorian year a Chinese or Korean year starts in, in the language's
// digits. Without month names, ICU also writes the year as a romanized
// cycle name like bing-wu, often with no other year.
const relatedYear = (
  calendarId: string,
  language: string,
  instant: Date
): string => {
  const year = new Intl.DateTimeFormat("en", {
    year: "numeric",
    calendar: calendarId,
    timeZone: "UTC",
  })
    .formatToParts(instant)
    .find((value) => partType(value) === "relatedYear")?.value;
  return year
    ? new Intl.NumberFormat(language, { useGrouping: false }).format(
        Number(year)
      )
    : "";
};

// Builds the full date again from its parts with some of them replaced,
// then tidies the spaces and empty brackets that leaves
const rebuildText = (
  parts: Intl.DateTimeFormatPart[],
  replacements: Partial<Record<string, string>>
): string =>
  parts
    .map((value, index) => {
      const replacement = replacements[partType(value)];
      if (replacement !== undefined) {
        return ` ${replacement} `;
      }
      // A replaced month number takes its suffix, like 月, with it
      if (
        index > 0 &&
        parts[index - 1].type === "month" &&
        replacements.month
      ) {
        return value.value.replace(/^\p{L}/u, "");
      }
      return value.value;
    })
    .join("")
    .replace(/\(\s*\)/gu, "")
    .replace(/\s+/gu, " ")
    .trim();

const dateText = (
  calendarId: string,
  language: string,
  instant: Date,
  month: string,
  monthName: string
): string => {
  const textFormatter = formatter(calendarId, language, "text");
  const parts = textFormatter.formatToParts(instant);
  const textMonth = parts.find((value) => value.type === "month")?.value ?? "";
  // "27. M06bis yi-si" becomes "27. 6bis 2025"
  if (MONTH_CODE.test(textMonth)) {
    return rebuildText(parts, {
      month,
      yearName: parts.some((value) => partType(value) === "relatedYear")
        ? ""
        : relatedYear(calendarId, language, instant),
    });
  }
  if (NAMED_MONTH_CALENDARS.has(calendarId) && MONTH_POSITION.test(textMonth)) {
    // Some languages only number the month in their long date, like
    // Slovak "13. 6. 5787 AM", but name it when asked for a month name
    const namedFormatter = formatter(calendarId, language, "namedText");
    const namedParts = namedFormatter.formatToParts(instant);
    if (
      !MONTH_POSITION.test(
        namedParts.find((value) => value.type === "month")?.value ?? ""
      )
    ) {
      return namedFormatter.format(instant);
    }
    // "希伯来历5787年6月13日" becomes "希伯来历5787年 Adar I 13日"
    return rebuildText(parts, { month: monthName });
  }
  return textFormatter.format(instant);
};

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
  let monthName = formatter(calendarId, language, "monthName").format(instant);
  // Hebrew month positions shift in leap years, so take the English name,
  // the usual transliteration, when the language has none
  if (NAMED_MONTH_CALENDARS.has(calendarId) && MONTH_POSITION.test(monthName)) {
    monthName = formatter(calendarId, "en", "monthName").format(instant);
  }
  const result: AlternateDate = {
    calendarId,
    day: part("day"),
    month: NAMED_MONTH_CALENDARS.has(calendarId) ? monthName : part("month"),
    separator,
    monthName,
    text: dateText(calendarId, language, instant, part("month"), monthName),
  };
  if (dates.size >= MAX_CACHED_DATES) {
    dates.clear();
  }
  dates.set(key, result);
  return result;
};

const UNNAMED_MONTH = /^M\d|^\p{Nd}|bis$/u;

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
  // M06bis, a number like 10, or a leap month as "Sixth Monthbis", so the
  // numbers are clearer
  if (format === "named" && !UNNAMED_MONTH.test(date.monthName)) {
    return `(${date.day} ${date.monthName})`;
  }
  // Months without a number (Hebrew) keep their name, even one that starts
  // with a digit like Latvian "1. adars"
  if (
    NAMED_MONTH_CALENDARS.has(date.calendarId) ||
    !/^\p{Nd}/u.test(date.month)
  ) {
    return `(${date.day} ${date.month})`;
  }
  // The separator keeps the language's direction mark, so right-to-left
  // languages show the day on the same side as other dates
  return dayFirst(locale)
    ? `(${date.day}${date.separator}${date.month})`
    : `(${date.month}${date.separator}${date.day})`;
};
