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
  numericYear: { year: "numeric", month: "numeric", day: "numeric" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

type FormatStyle = keyof typeof FORMAT_OPTIONS;

const formatters = new Map<string, Intl.DateTimeFormat>();

const formatter = (
  calendarId: string,
  language: string,
  style: FormatStyle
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

// TypeScript's types miss the relatedYear and yearName parts of Chinese
// and Korean dates
const partType = (part: Intl.DateTimeFormatPart): string => part.type;

/** One day in one calendar, written by Intl as the parts of a style. */
type DayParts = (
  language: string,
  style: FormatStyle
) => Intl.DateTimeFormatPart[];

const intlDay =
  (calendarId: string, instant: Date): DayParts =>
  (language, style) =>
    formatter(calendarId, language, style).formatToParts(instant);

const joinParts = (parts: Intl.DateTimeFormatPart[]): string =>
  parts.map((value) => value.value).join("");

const DAY_MS = 24 * 60 * 60 * 1000;

const addDays = (instant: Date, days: number): Date =>
  new Date(instant.getTime() + days * DAY_MS);

// ICU, which Chrome and Edge use for Intl, puts some new moons of the
// Chinese and Korean calendars on the wrong day (ICU-23469): a month starts
// a day early or late, and a few leap months land on the wrong month.
// Temporal in Chrome and Edge computes these calendars itself (temporal_rs
// with ICU4X) and gets them right, so the date comes from the browser's
// Temporal where it has one.
const LUNAR_CALENDARS = new Set(["chinese", "dangi"]);

/** A lunar date as Temporal gives it: `year` is the related ISO year. */
interface LunarDate {
  year: number;
  monthCode: string;
  day: number;
}

// The few members of Temporal used here
interface TemporalApi {
  PlainDate: {
    from(day: string): { withCalendar(calendarId: string): LunarDate };
  };
}

// Official dates that ICU 78 gets wrong: Chinese New Year 2027 and the end
// of the Chinese year 2029 (Hong Kong Observatory), and the Korean second
// month of 2017 (KASI)
const OFFICIAL_LUNAR_DATES: [string, string, LunarDate][] = [
  ["2027-02-06", "chinese", { year: 2027, monthCode: "M01", day: 1 }],
  ["2030-02-02", "chinese", { year: 2029, monthCode: "M12", day: 30 }],
  ["2017-02-26", "dangi", { year: 2017, monthCode: "M02", day: 1 }],
];

const sameLunarDate = (a: LunarDate | undefined, b: LunarDate): boolean =>
  a?.year === b.year && a.monthCode === b.monthCode && a.day === b.day;

let checkedTemporal: TemporalApi | null | undefined;

/**
 * The browser's own Temporal, when it gets the official dates right.
 * Polyfills like temporal-polyfill compute these calendars from Intl, so
 * they bring the same wrong dates back: only a Temporal implemented by the
 * browser (its functions print as native code) counts.
 */
const lunarTemporal = (): TemporalApi | undefined => {
  if (checkedTemporal === undefined) {
    checkedTemporal = null;
    const temporal = (globalThis as { Temporal?: TemporalApi }).Temporal;
    try {
      if (
        temporal &&
        Function.prototype.toString
          .call(temporal.PlainDate)
          .includes("[native code]") &&
        OFFICIAL_LUNAR_DATES.every(([day, calendarId, official]) =>
          sameLunarDate(
            temporal.PlainDate.from(day).withCalendar(calendarId),
            official
          )
        )
      ) {
        checkedTemporal = temporal;
      }
    } catch (_err) {
      // A Temporal that cannot convert to these calendars is not used
    }
  }
  return checkedTemporal ?? undefined;
};

const ENGLISH_MONTH = /^(\d+)(bis)?$/u;

// The lunar date Intl gives a day, from its English numbers like 6bis/27
const intlLunarDate = (
  calendarId: string,
  instant: Date
): LunarDate | undefined => {
  const parts = formatter(calendarId, "en", "numericYear").formatToParts(
    instant
  );
  const part = (type: string) =>
    parts.find((value) => partType(value) === type)?.value ?? "";
  const month = ENGLISH_MONTH.exec(part("month"));
  if (!month) {
    return undefined;
  }
  return {
    year: Number(part("relatedYear")),
    monthCode: `M${month[1].padStart(2, "0")}${month[2] ? "L" : ""}`,
    day: Number(part("day")),
  };
};

// Up to about two centuries away, in steps that cannot skip a lunar month
const MONTH_STEP_DAYS = 29;
const MAX_MONTH_STEPS = 2500;
const MAX_DAY_STEPS = 120;

const donors = new Map<string, Date | null>();

// A day Intl writes with a month code or day number, to borrow how Intl
// writes that field. The written field does not depend on the year, so one
// day per field is enough.
const donorDay = (
  calendarId: string,
  instant: Date,
  field: "monthCode" | "day",
  value: string | number
): Date | undefined => {
  const key = `${calendarId}|${field}|${value}`;
  let result = donors.get(key);
  if (result === undefined) {
    result = null;
    const matches = (candidate: Date) =>
      intlLunarDate(calendarId, candidate)?.[field] === value;
    // Day 30 is always within a few months; a month code may only come
    // back in another year
    const step = field === "day" ? 1 : MONTH_STEP_DAYS;
    const steps = field === "day" ? MAX_DAY_STEPS : MAX_MONTH_STEPS;
    for (let index = 1; index <= steps && !result; index++) {
      for (const sign of [-1, 1]) {
        const candidate = addDays(instant, sign * index * step);
        if (matches(candidate)) {
          result = candidate;
          break;
        }
      }
    }
    donors.set(key, result);
  }
  return result ?? undefined;
};

/**
 * The parts of a Chinese or Korean day, with the lunar date from Temporal.
 * Where Intl gives the day another date, they come from a nearby day Intl
 * writes with Temporal's date, or else are put together from days Intl
 * writes with the same year, month and day: that keeps the language's month
 * names, leap month marker and digits.
 */
const lunarDayParts = (
  calendarId: string,
  day: string,
  instant: Date
): DayParts => {
  const intl = intlDay(calendarId, instant);
  const temporal = lunarTemporal();
  if (!temporal) {
    return intl;
  }
  let lunar: LunarDate;
  try {
    lunar = temporal.PlainDate.from(day).withCalendar(calendarId);
  } catch (_err) {
    return intl;
  }
  const nearby = [0, -1, 1, -2, 2].map((offset) => addDays(instant, offset));
  const same = nearby.find((candidate) =>
    sameLunarDate(intlLunarDate(calendarId, candidate), lunar)
  );
  if (same) {
    return intlDay(calendarId, same);
  }
  const sameYear = nearby.find(
    (candidate) => intlLunarDate(calendarId, candidate)?.year === lunar.year
  );
  const sameMonth = donorDay(calendarId, instant, "monthCode", lunar.monthCode);
  const sameDay = donorDay(calendarId, instant, "day", lunar.day);
  if (!sameYear || !sameMonth || !sameDay) {
    return intl;
  }
  return (language, style) => {
    const valueOf = (donor: Date, type: string) =>
      formatter(calendarId, language, style)
        .formatToParts(donor)
        .find((value) => value.type === type)?.value;
    const month = valueOf(sameMonth, "month");
    const date = valueOf(sameDay, "day");
    return formatter(calendarId, language, style)
      .formatToParts(sameYear)
      .map((value) => {
        if (value.type === "month" && month !== undefined) {
          return { ...value, value: month };
        }
        if (value.type === "day" && date !== undefined) {
          return { ...value, value: date };
        }
        return value;
      });
  };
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
  dayParts: DayParts,
  month: string,
  monthName: string
): string => {
  const parts = dayParts(language, "text");
  const textMonth = parts.find((value) => value.type === "month")?.value ?? "";
  // "27. M06bis yi-si" becomes "27. 6bis". ICU writes the year as a
  // romanized cycle name like yi-si, and a Gregorian year next to a month
  // number would read like a Gregorian date, so the year is left out.
  if (MONTH_CODE.test(textMonth)) {
    return rebuildText(parts, { month, yearName: "", relatedYear: "" });
  }
  if (NAMED_MONTH_CALENDARS.has(calendarId) && MONTH_POSITION.test(textMonth)) {
    // Some languages only number the month in their long date, like
    // Slovak "13. 6. 5787 AM", but name it when asked for a month name
    const namedParts = dayParts(language, "namedText");
    if (
      !MONTH_POSITION.test(
        namedParts.find((value) => value.type === "month")?.value ?? ""
      )
    ) {
      return joinParts(namedParts);
    }
    // "希伯来历5787年6月13日" becomes "希伯来历5787年 Adar I 13日"
    return rebuildText(parts, { month: monthName });
  }
  return joinParts(parts);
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
  const dayParts = LUNAR_CALENDARS.has(calendarId)
    ? lunarDayParts(calendarId, day, instant)
    : intlDay(calendarId, instant);
  const parts = dayParts(language, "numeric");
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((value) => value.type === type)?.value ?? "";
  const dayIndex = parts.findIndex((value) => value.type === "day");
  const monthIndex = parts.findIndex((value) => value.type === "month");
  const separator =
    parts
      .slice(Math.min(dayIndex, monthIndex) + 1, Math.max(dayIndex, monthIndex))
      .find((value) => value.type === "literal")?.value ?? "/";
  let monthName = joinParts(dayParts(language, "monthName"));
  // Hebrew month positions shift in leap years, so take the English name,
  // the usual transliteration, when the language has none
  if (NAMED_MONTH_CALENDARS.has(calendarId) && MONTH_POSITION.test(monthName)) {
    monthName = joinParts(dayParts("en", "monthName"));
  }
  const result: AlternateDate = {
    calendarId,
    day: part("day"),
    month: NAMED_MONTH_CALENDARS.has(calendarId) ? monthName : part("month"),
    separator,
    monthName,
    text: dateText(calendarId, language, dayParts, part("month"), monthName),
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
