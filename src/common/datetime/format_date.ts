import type { HassConfig } from "home-assistant-js-websocket";
import memoizeOne from "memoize-one";
import type { FrontendLocaleData } from "../../data/translation";
import { DateFormat } from "../../data/translation";
import { resolveTimeZone } from "./resolve-time-zone";

// Tuesday, August 10
export const formatDateWeekdayDay = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateWeekdayDayMem(locale, config.time_zone).format(dateObj);

const formatDateWeekdayDayMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// August 10, 2021
export const formatDate = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateMem(locale, config.time_zone).format(dateObj);

const formatDateMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// Aug 10, 2021
export const formatDateShort = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateShortMem(locale, config.time_zone).format(dateObj);

const formatDateShortMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

const CUSTOM_DATE_FORMAT_PARTS = /YYYY|YY|MM|M|DD|D|[-/. ]/g;

// Each token sets one Intl option. The option name is also the part type
// that formatToParts returns for it.
const CUSTOM_DATE_TOKENS: Record<
  string,
  ["year" | "month" | "day", "numeric" | "2-digit"]
> = {
  YYYY: ["year", "numeric"],
  YY: ["year", "2-digit"],
  MM: ["month", "2-digit"],
  M: ["month", "numeric"],
  DD: ["day", "2-digit"],
  D: ["day", "numeric"],
};

/**
 * Splits a custom date format, like "YYYY-MM-DD", into tokens and separators.
 * Returns undefined when the format has other characters, or does not have
 * exactly one year, one month and one day token.
 */
export const parseCustomDateFormat = (format: string): string[] | undefined => {
  const parts = format.match(CUSTOM_DATE_FORMAT_PARTS);
  if (!parts || parts.join("") !== format) {
    return undefined;
  }
  const fields = parts
    .filter((part) => part in CUSTOM_DATE_TOKENS)
    .map((part) => CUSTOM_DATE_TOKENS[part][0]);
  if (fields.length !== 3 || new Set(fields).size !== 3) {
    return undefined;
  }
  return parts;
};

// Each token gets its own formatter. Formatting the fields together lets
// Intl apply the locale's pattern, which can change the requested widths.
const formatDateCustomMem = memoizeOne(
  (format: string | undefined, language: string, timeZone: string) => {
    const parts = format ? parseCustomDateFormat(format) : undefined;
    return parts?.map((part) => {
      if (!(part in CUSTOM_DATE_TOKENS)) {
        return part;
      }
      const [field, style] = CUSTOM_DATE_TOKENS[part];
      return {
        field,
        formatter: new Intl.DateTimeFormat(language, {
          [field]: style,
          timeZone,
        }),
      };
    });
  }
);

// 10/08/2021
export const formatDateNumeric = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => {
  if (locale.date_format === DateFormat.custom) {
    const custom = formatDateCustomMem(
      locale.date_format_custom,
      locale.language,
      resolveTimeZone(locale.time_zone, config.time_zone)
    );
    if (custom) {
      return custom
        .map((part) =>
          typeof part === "string"
            ? part
            : part.formatter
                .formatToParts(dateObj)
                .find(({ type }) => type === part.field)?.value
        )
        .join("");
    }
  }

  const formatter = formatDateNumericMem(locale, config.time_zone);

  // A custom format that is missing or not valid falls back to the language
  if (
    locale.date_format === DateFormat.language ||
    locale.date_format === DateFormat.system ||
    locale.date_format === DateFormat.custom
  ) {
    return formatter.format(dateObj);
  }

  const parts = formatter.formatToParts(dateObj);

  const literal = parts.find((value) => value.type === "literal")?.value;
  const day = parts.find((value) => value.type === "day")?.value;
  const month = parts.find((value) => value.type === "month")?.value;
  const year = parts.find((value) => value.type === "year")?.value;

  const lastPart = parts[parts.length - 1];
  let lastLiteral = lastPart?.type === "literal" ? lastPart?.value : "";

  if (locale.language === "bg" && locale.date_format === DateFormat.YMD) {
    lastLiteral = "";
  }

  const formats = {
    [DateFormat.DMY]: `${day}${literal}${month}${literal}${year}${lastLiteral}`,
    [DateFormat.MDY]: `${month}${literal}${day}${literal}${year}${lastLiteral}`,
    [DateFormat.YMD]: `${year}${literal}${month}${literal}${day}${lastLiteral}`,
  };

  return formats[locale.date_format];
};

const formatDateNumericMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) => {
    const localeString =
      locale.date_format === DateFormat.system ? undefined : locale.language;

    if (
      locale.date_format === DateFormat.language ||
      locale.date_format === DateFormat.system
    ) {
      return new Intl.DateTimeFormat(localeString, {
        year: "numeric",
        month: "numeric",
        day: "numeric",
        timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
      });
    }

    return new Intl.DateTimeFormat(localeString, {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    });
  }
);

// Aug 10
export const formatDateVeryShort = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateVeryShortMem(locale, config.time_zone).format(dateObj);

const formatDateVeryShortMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      day: "numeric",
      month: "short",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// August 2021
export const formatDateMonthYear = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateMonthYearMem(locale, config.time_zone).format(dateObj);

const formatDateMonthYearMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      month: "long",
      year: "numeric",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// August
export const formatDateMonth = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateMonthMem(locale, config.time_zone).format(dateObj);

const formatDateMonthMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      month: "long",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// Aug
export const formatDateMonthShort = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateMonthShortMem(locale, config.time_zone).format(dateObj);

const formatDateMonthShortMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      month: "short",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// 2021
export const formatDateYear = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateYearMem(locale, config.time_zone).format(dateObj);

const formatDateYearMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      year: "numeric",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// Monday
export const formatDateWeekday = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateWeekdayMem(locale, config.time_zone).format(dateObj);

const formatDateWeekdayMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      weekday: "long",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// Mon
export const formatDateWeekdayShort = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateWeekdayShortMem(locale, config.time_zone).format(dateObj);

const formatDateWeekdayShortMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      weekday: "short",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// Mon, Aug 10
export const formatDateWeekdayVeryShortDate = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) =>
  formatDateWeekdayVeryShortDateMem(locale, config.time_zone).format(dateObj);

const formatDateWeekdayVeryShortDateMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

// Mon, Aug 10, 2021
export const formatDateWeekdayShortDate = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => formatDateWeekdayShortDateMem(locale, config.time_zone).format(dateObj);

const formatDateWeekdayShortDateMem = memoizeOne(
  (locale: FrontendLocaleData, serverTimeZone: string) =>
    new Intl.DateTimeFormat(locale.language, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: resolveTimeZone(locale.time_zone, serverTimeZone),
    })
);

/**
 * Format a date as YYYY-MM-DD.
 * Locale/config are only used to resolve the time zone.
 *
 * The date is built from its parts, with Latin digits and the Gregorian
 * calendar, instead of relying on the output of a locale. The polyfilled
 * Intl.DateTimeFormat only has data for the user's language, so asking it for
 * "en-CA" returns that language's date order and digits.
 */
export const formatISODateOnly = (
  dateObj: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => {
  const formatter = formatISODateOnlyMem(
    resolveTimeZone(locale.time_zone, config.time_zone)
  );
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const part of formatter.formatToParts(dateObj)) {
    parts[part.type] = part.value;
  }
  return `${parts.year}-${parts.month}-${parts.day}`;
};

const formatISODateOnlyMem = memoizeOne(
  (timeZone: string) =>
    new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      numberingSystem: "latn",
      calendar: "gregory",
      timeZone,
    })
);

// 2026-08-10/2026-08-15
export const formatCallyDateRange = (
  start: Date,
  end: Date,
  locale: FrontendLocaleData,
  config: HassConfig
) => {
  const startDate = formatISODateOnly(start, locale, config);
  const endDate = formatISODateOnly(end, locale, config);

  return `${startDate}/${endDate}`;
};

/**
 * August 2021, for calendar days coming out of cally.
 *
 * cally hands out calendar days as `Date` objects anchored to UTC midnight, and
 * formats its own headings in UTC too. Anything derived from a cally event has
 * to be formatted the same way: the resolved time zone shifts the day back for
 * negative UTC offsets, which becomes a wrong month — and in January a wrong
 * year — whenever the day is the 1st.
 */
export const formatCallyMonthYear = (
  dateObj: Date,
  locale: FrontendLocaleData
) => formatCallyMonthYearMem(locale.language).format(dateObj);

const formatCallyMonthYearMem = memoizeOne(
  (language: string) =>
    new Intl.DateTimeFormat(language, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })
);
