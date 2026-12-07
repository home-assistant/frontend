import { tz } from "@date-fns/tz";
import { addDays, parseISO, startOfDay } from "date-fns";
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

const DAY = 24 * 60 * 60 * 1000;

const startOfUTCWeek = (date: Date, weekStartsOn: number) =>
  date.getTime() - ((date.getUTCDay() - weekStartsOn + 7) % 7) * DAY;

/**
 * The date represents a calendar day at midnight UTC, without a time zone.
 * Computed from UTC fields: `tz("UTC")` needs "longOffset" from Intl.
 */
export const relativeDate = (
  date: Date,
  locale: FrontendLocaleData,
  config: HassConfig,
  now = new Date(),
  style: Intl.RelativeTimeFormatStyle = "long"
): string => {
  const today = parseISO(`${formatISODateOnly(now, locale, config)}T00:00:00Z`);
  const days = Math.round((date.getTime() - today.getTime()) / DAY);
  const formatter = formatRelTimeMem(locale, style);
  if (Math.abs(days) < DEFAULT_THRESHOLDS.day) {
    return formatter.format(days, "day");
  }
  const weekStartsOn = firstWeekdayIndex(locale);
  const weeks = Math.round(
    (startOfUTCWeek(date, weekStartsOn) - startOfUTCWeek(today, weekStartsOn)) /
      (7 * DAY)
  );
  if (weeks === 0) {
    return formatter.format(days, "day");
  }
  if (Math.abs(weeks) < DEFAULT_THRESHOLDS.week) {
    return formatter.format(weeks, "week");
  }
  const years = date.getUTCFullYear() - today.getUTCFullYear();
  const months = years * 12 + date.getUTCMonth() - today.getUTCMonth();
  if (months === 0) {
    return formatter.format(weeks, "week");
  }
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
