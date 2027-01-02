export type DurationUnit =
  "days" | "hours" | "minutes" | "seconds" | "milliseconds";

/** The units from large to small, with their length in milliseconds. */
export const UNITS: [DurationUnit, number][] = [
  ["days", 86400000],
  ["hours", 3600000],
  ["minutes", 60000],
  ["seconds", 1000],
  ["milliseconds", 1],
];

export type DurationValues = Partial<Record<DurationUnit, number>>;

/**
 * Reads a duration like `1:30:00`, `-0:05` or `0:00:02.5` into milliseconds.
 * With two numbers, they are hours and minutes. A single number is seconds,
 * like in Home Assistant.
 */
export const parseDuration = (value: string): number | undefined => {
  const match =
    /^([-−+]?)(?:(\d{1,9}):(\d{1,9})(?::(\d{1,9})(?:\.(\d+))?)?|(\d{1,10})(?:\.(\d+))?)$/.exec(
      value.trim()
    );
  if (!match) {
    return undefined;
  }
  const [, sign, hours, minutes, seconds, fraction, only, onlyFraction] = match;
  const total =
    Number(hours ?? 0) * 3600000 +
    Number(minutes ?? 0) * 60000 +
    Number(seconds ?? only ?? 0) * 1000 +
    Number((fraction ?? onlyFraction ?? "").slice(0, 3).padEnd(3, "0"));
  return total && sign && sign !== "+" ? -total : total;
};

/** Splits a duration over `units`. The largest one takes all that is left. */
export const splitDuration = (
  total: number,
  units: readonly DurationUnit[]
): DurationValues => {
  let rest = Math.abs(total);
  const values: DurationValues = {};
  for (const [unit, length] of UNITS) {
    if (units.includes(unit)) {
      values[unit] = Math.floor(rest / length);
      rest %= length;
    }
  }
  return values;
};

/** The length of the units together, in milliseconds. */
export const joinDuration = (values: DurationValues): number =>
  UNITS.reduce(
    (total, [unit, length]) => total + (values[unit] ?? 0) * length,
    0
  );

/** Writes milliseconds as `[-]HH:MM[:SS[.mmm]]`. */
export const formatDuration = (
  total: number,
  { seconds, milliseconds }: { seconds: boolean; milliseconds: boolean }
): string => {
  const values = splitDuration(total, [
    "hours",
    "minutes",
    "seconds",
    "milliseconds",
  ]);
  const pad = (unit: DurationUnit, length = 2) =>
    String(values[unit]).padStart(length, "0");
  return [
    total < 0 ? "-" : "",
    `${pad("hours")}:${pad("minutes")}`,
    seconds || milliseconds ? `:${pad("seconds")}` : "",
    milliseconds ? `.${pad("milliseconds", 3)}` : "",
  ].join("");
};

const FALLBACK_LABELS: Record<DurationUnit, string> = {
  days: "d",
  hours: "h",
  minutes: "m",
  seconds: "s",
  milliseconds: "ms",
};

const formats = new Map<string, Intl.NumberFormat | undefined>();

const getFormat = (
  locale: string | undefined,
  unit: DurationUnit
): Intl.NumberFormat | undefined => {
  const key = `${locale} ${unit}`;
  if (!formats.has(key)) {
    let format: Intl.NumberFormat | undefined;
    try {
      format = new Intl.NumberFormat(locale, {
        style: "unit",
        unit: unit.slice(0, -1),
        unitDisplay: "narrow",
      });
    } catch (_err) {
      // Units are from Chrome 77
    }
    formats.set(key, format);
  }
  return formats.get(key);
};

/** The short text for a unit in a language, and whether it goes first. */
export const getUnitLabel = (
  locale: string | undefined,
  unit: DurationUnit,
  value: number
): { text: string; before: boolean } => {
  const parts = getFormat(locale, unit)?.formatToParts(value) ?? [];
  const index = parts.findIndex(({ type }) => type === "unit");
  return index === -1
    ? { text: FALLBACK_LABELS[unit], before: false }
    : {
        text: parts[index].value.trim(),
        before: index < parts.findIndex(({ type }) => type === "integer"),
      };
};
