import type { SegmentValues } from "../../../utils/field/segments";

export type HacInputTimeHourFormat = "auto" | "12" | "24";

export interface TimeFormat {
  hour12: boolean;
  /** Text between hours and minutes, `:` or `.`. */
  separator: string;
  /** The words for AM and PM. */
  dayPeriods: [string, string];
  /** Whether AM and PM come before the hours, like in Korean. */
  dayPeriodFirst: boolean;
}

// Any day works, only the time of day is read
const MORNING = Date.UTC(2020, 0, 1, 9, 5);
const AFTERNOON = Date.UTC(2020, 0, 1, 15, 5);

const formats = new Map<string, TimeFormat>();

const findDayPeriod = (parts: Intl.DateTimeFormatPart[]): number =>
  // Old versions of Chrome call it "dayperiod"
  parts.findIndex(({ type }) => type.toLowerCase() === "dayperiod");

const readFormat = (
  locale: string | undefined,
  hourFormat: HacInputTimeHourFormat
): TimeFormat => {
  const hour12 =
    hourFormat === "auto"
      ? Boolean(
          new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions()
            .hour12
        )
      : hourFormat === "12";
  const parts = (time: number, twelve: boolean) =>
    new Intl.DateTimeFormat(locale, {
      hour: "numeric",
      minute: "2-digit",
      hour12: twelve,
      timeZone: "UTC",
    }).formatToParts(time);

  const shown = parts(MORNING, hour12);
  const separator =
    shown[shown.findIndex(({ type }) => type === "minute") - 1]?.value.trim();
  const am = parts(MORNING, true);
  const pm = parts(AFTERNOON, true);
  const index = findDayPeriod(am);
  return {
    hour12,
    // Some languages have words there, like "h" in Canadian French
    separator: separator === "." ? "." : ":",
    dayPeriods: [
      am[index]?.value || "AM",
      pm[findDayPeriod(pm)]?.value || "PM",
    ],
    dayPeriodFirst:
      index !== -1 && index < am.findIndex(({ type }) => type === "hour"),
  };
};

/** How a locale writes a time of day. */
export const getTimeFormat = (
  locale: string | undefined,
  hourFormat: HacInputTimeHourFormat
): TimeFormat => {
  const key = `${locale} ${hourFormat}`;
  let format = formats.get(key);
  if (!format) {
    format = readFormat(locale, hourFormat);
    formats.set(key, format);
  }
  return format;
};

/** The hours from 1 to 12 with 0 for AM and 1 for PM, for an hour of the day. */
export const toHour12 = (
  hour: number
): { hours: number; dayPeriod: 0 | 1 } => ({
  hours: hour % 12 || 12,
  dayPeriod: hour >= 12 ? 1 : 0,
});

/** The hour of the day for hours from 1 to 12 with AM (0) or PM (1). */
export const toHour24 = (hours: number, dayPeriod: number): number =>
  (hours % 12) + (dayPeriod ? 12 : 0);

const pad = (value: number): string => String(value).padStart(2, "0");

export const formatTime = (
  hours: number,
  minutes: number,
  seconds?: number
): string =>
  [hours, minutes, ...(seconds === undefined ? [] : [seconds])]
    .map(pad)
    .join(":");

/** Reads a time of day like `14:30` or `14:30:15`, always in 24 hours. */
export const parseTime = (
  value: string
): { hours: number; minutes: number; seconds: number } | undefined => {
  // Home Assistant can send fractions of a second
  const match = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.\d+)?)?$/.exec(
    value.trim()
  );
  if (!match) {
    return undefined;
  }
  const [hours, minutes, seconds] = match
    .slice(1)
    .map((part) => Number(part ?? 0));
  return hours < 24 && minutes < 60 && seconds < 60
    ? { hours, minutes, seconds }
    : undefined;
};

// With the marks, because only a vowel sign tells AM from PM in Sinhala
const letters = (text: string): string =>
  text.toLocaleLowerCase().replace(/[^\p{L}\p{M}]/gu, "");

/**
 * Reads a time someone pasted, like `14:30`, `2:30 PM`, `오후 2:30` or `1430`.
 * In 12 hours, a time without AM or PM leaves `dayPeriod` out, unless the hour
 * can only be one of them.
 */
export const parsePastedTime = (
  text: string,
  { hour12, dayPeriods }: Pick<TimeFormat, "hour12" | "dayPeriods">
): SegmentValues | undefined => {
  const match =
    /^([^\d]*)(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?([^\d]*)$/.exec(text) ??
    /^()(\d{1,2})(\d{2})()()$/.exec(text);
  if (!match) {
    return undefined;
  }
  const time = parseTime(`${match[2]}:${match[3]}:${match[4] || 0}`);
  const word = letters(match[1] + match[5]);
  const dayPeriod = [
    [letters(dayPeriods[0]), "am", "a"],
    [letters(dayPeriods[1]), "pm", "p"],
  ].findIndex((words) => word && words.includes(word));
  if (!time || (word && dayPeriod === -1)) {
    return undefined;
  }
  const { minutes, seconds } = time;
  let { hours } = time;
  if (dayPeriod !== -1 && hours >= 1 && hours <= 12) {
    hours = toHour24(hours, dayPeriod);
  } else if (hour12 && hours >= 1 && hours <= 12) {
    return { hours, minutes, seconds };
  }
  return hour12
    ? { ...toHour12(hours), minutes, seconds }
    : { hours, minutes, seconds };
};
