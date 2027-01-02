import memoizeOne from "memoize-one";
import type { HaDurationData } from "../../components/ha-duration-input";
import type { FrontendLocaleData } from "../../data/translation";
import { round } from "../number/round";

const leftPad = (num: number) => (num < 10 ? `0${num}` : num);

export const formatNumericDuration = (
  locale: FrontendLocaleData,
  duration: HaDurationData
) => {
  // Numbers in YAML can be quoted
  let d = Number(duration.days) || 0;
  let h = Number(duration.hours) || 0;
  let m = Number(duration.minutes) || 0;
  let s = Number(duration.seconds) || 0;
  const ms = Number(duration.milliseconds) || 0;

  // Milliseconds on their own keep their unit, otherwise they are a fraction
  // of the seconds
  if (ms > 0 && (d > 0 || h > 0 || m > 0 || s > 0)) {
    s = round(s + ms / 1000, 3);
  }
  // Carry what does not fit in a unit to the next one that is shown
  if (s >= 60 && (d > 0 || h > 0 || m > 0)) {
    m += Math.floor(s / 60);
    s = round(s % 60, 6);
  }
  if (m >= 60 && (d > 0 || h > 0)) {
    h += Math.floor(m / 60);
    m %= 60;
  }
  if (h >= 24 && d > 0) {
    d += Math.floor(h / 24);
    h %= 24;
  }

  if (d > 0) {
    return `${Intl.NumberFormat(locale.language, {
      style: "unit",
      unit: "day",
      unitDisplay: "long",
    }).format(d)} ${h}:${leftPad(m)}:${leftPad(s)}`;
  }
  if (h > 0) {
    return `${h}:${leftPad(m)}:${leftPad(s)}`;
  }
  if (m > 0) {
    return `${m}:${leftPad(s)}`;
  }
  if (s > 0) {
    return Intl.NumberFormat(locale.language, {
      style: "unit",
      unit: "second",
      unitDisplay: "long",
    }).format(s);
  }
  if (ms > 0) {
    return Intl.NumberFormat(locale.language, {
      style: "unit",
      unit: "millisecond",
      unitDisplay: "long",
    }).format(ms);
  }
  return null;
};

const formatDurationLongMem = memoizeOne(
  (locale: FrontendLocaleData) =>
    new Intl.DurationFormat(locale.language, {
      style: "long",
    })
);

export const formatDurationLong = (
  locale: FrontendLocaleData,
  duration: HaDurationData
) => formatDurationLongMem(locale).format(duration);

const formatDurationNarrowMem = memoizeOne(
  (locale: FrontendLocaleData) =>
    new Intl.DurationFormat(locale.language, {
      style: "narrow",
    })
);

export const formatDurationNarrow = (
  locale: FrontendLocaleData,
  duration: HaDurationData
) => formatDurationNarrowMem(locale).format(duration);

const formatDigitalDurationMem = memoizeOne(
  (locale: FrontendLocaleData) =>
    new Intl.DurationFormat(locale.language, {
      style: "digital",
      hoursDisplay: "auto",
    })
);

export const formatDurationDigital = (
  locale: FrontendLocaleData,
  duration: HaDurationData
) => formatDigitalDurationMem(locale).format(duration);

export const DURATION_UNITS = ["min", "h", "d"] as const;

type DurationUnit = (typeof DURATION_UNITS)[number];

const formatDurationDayMem = memoizeOne(
  (locale: FrontendLocaleData) =>
    new Intl.DurationFormat(locale.language, {
      style: "narrow",
      daysDisplay: "always",
    })
);

const formatDurationHourMem = memoizeOne(
  (locale: FrontendLocaleData) =>
    new Intl.DurationFormat(locale.language, {
      style: "narrow",
      hoursDisplay: "always",
    })
);

const formatDurationMinuteMem = memoizeOne(
  (locale: FrontendLocaleData) =>
    new Intl.DurationFormat(locale.language, {
      style: "narrow",
      minutesDisplay: "always",
    })
);

// Splits a value into whole units and whole sub-units, e.g. 1.15 h into 1 h
// and 9 min. The magnitude is converted to sub-units and rounded before
// flooring, as floating point math puts many of them just below a whole number:
// (1.15 - 1) * 60 is 8.999999999999995. Both parts share the sign of value so
// Intl.DurationFormat does not reject negative fractions for mixed signs.
const splitDuration = (value: number, subUnits: number): [number, number] => {
  const sign = value < 0 ? -1 : 1;
  const total = Math.floor(round(Math.abs(value) * subUnits, 6));
  const units = Math.floor(total / subUnits);
  return [sign * units, sign * (total - units * subUnits)];
};

export const formatDuration = (
  locale: FrontendLocaleData,
  duration: string,
  unit: DurationUnit,
  precision?: number | undefined
): string => {
  // Only pre-round for whole units; rounding to decimal places before
  // splitting into base-60 or base-24 skews repeating fractions (e.g. 2/60 h).
  const value =
    precision === 0 ? round(parseFloat(duration), 0) : parseFloat(duration);

  switch (unit) {
    case "d": {
      const [days, hours] = splitDuration(value, 24);
      const input = {
        days,
        hours,
      };
      return formatDurationDayMem(locale).format(input);
    }
    case "h": {
      const [hours, minutes] = splitDuration(value, 60);
      const input = {
        hours,
        minutes,
      };
      return formatDurationHourMem(locale).format(input);
    }
    case "min": {
      const [minutes, seconds] = splitDuration(value, 60);
      const input = {
        minutes,
        seconds,
      };
      return formatDurationMinuteMem(locale).format(input);
    }
    default:
      throw new Error("Invalid duration unit");
  }
};
