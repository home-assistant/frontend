import { tz } from "@date-fns/tz";
import {
  addDays,
  differenceInCalendarDays,
  differenceInCalendarWeeks,
  differenceInCalendarMonths,
  differenceInCalendarYears,
  parseISO,
  startOfDay,
} from "date-fns";
import type { HassConfig } from "home-assistant-js-websocket";
import memoizeOne from "memoize-one";
import type { FrontendLocaleData } from "../../data/translation";
import { DEFAULT_THRESHOLDS, selectUnit } from "../util/select-unit";
import { firstWeekdayIndex } from "./first_weekday";
import { formatISODateOnly } from "./format_date";
import { resolveTimeZone } from "./resolve-time-zone";

const formatRelTimeMem = memoizeOne(
  (locale: FrontendLocaleData, style: Intl.RelativeTimeFormatStyle) =>
    new Intl.RelativeTimeFormat(locale.language, { numeric: "auto", style })
);

export const relativeTime = (
  from: Date,
  locale: FrontendLocaleData,
  to?: Date,
  includeTense = true,
  style: Intl.RelativeTimeFormatStyle = "long"
): string => {
  const diff = selectUnit(from, to, locale);
  if (includeTense) {
    return formatRelTimeMem(locale, style).format(diff.value, diff.unit);
  }
  return Intl.NumberFormat(locale.language, {
    style: "unit",
    unit: diff.unit,
    unitDisplay: style,
  }).format(Math.abs(diff.value));
};

/** The date represents a calendar day at midnight UTC, without a time zone. */
export const relativeDate = (
  date: Date,
  locale: FrontendLocaleData,
  config: HassConfig,
  now = new Date(),
  style: Intl.RelativeTimeFormatStyle = "long"
): string => {
  const today = parseISO(`${formatISODateOnly(now, locale, config)}T00:00:00Z`);
  const options = { in: tz("UTC") };
  const days = differenceInCalendarDays(date, today, options);
  const formatter = formatRelTimeMem(locale, style);
  if (Math.abs(days) < DEFAULT_THRESHOLDS.day) {
    return formatter.format(days, "day");
  }
  const weeks = differenceInCalendarWeeks(date, today, {
    ...options,
    weekStartsOn: firstWeekdayIndex(locale),
  });
  if (weeks === 0) {
    return formatter.format(days, "day");
  }
  if (Math.abs(weeks) < DEFAULT_THRESHOLDS.week) {
    return formatter.format(weeks, "week");
  }
  const months = differenceInCalendarMonths(date, today, options);
  if (months === 0) {
    return formatter.format(weeks, "week");
  }
  const years = differenceInCalendarYears(date, today, options);
  return Math.abs(months) < DEFAULT_THRESHOLDS.month || years === 0
    ? formatter.format(months, "month")
    : formatter.format(years, "year");
};

/**
 * The next moment the result of `relativeDate` can change: the start of the
 * next calendar day in the time zone of the profile.
 */
export const nextRelativeDateChange = (
  locale: FrontendLocaleData,
  config: HassConfig,
  now = new Date()
): Date => {
  const options = {
    in: tz(resolveTimeZone(locale.time_zone, config.time_zone)),
  };
  return new Date(startOfDay(addDays(now, 1, options), options).getTime());
};
