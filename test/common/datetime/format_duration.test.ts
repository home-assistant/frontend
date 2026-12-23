import "@formatjs/intl-durationformat/polyfill-force";
import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatDurationDigital,
  formatDurationLong,
  formatDurationNarrow,
  formatNumericDuration,
} from "../../../src/common/datetime/format_duration";
import type { FrontendLocaleData } from "../../../src/data/translation";
import {
  DateFormat,
  FirstWeekday,
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../../../src/data/translation";

const LOCALE: FrontendLocaleData = {
  language: "en",
  number_format: NumberFormat.language,
  time_format: TimeFormat.am_pm,
  date_format: DateFormat.language,
  time_zone: TimeZone.local,
  first_weekday: FirstWeekday.language,
};

describe("formatDuration", () => {
  it("works", () => {
    expect(formatDuration(LOCALE, "0.25", "min")).toBe("0 min, 15 sec");
    expect(formatDuration(LOCALE, "0.5", "min")).toBe("0 min, 30 sec");
    expect(formatDuration(LOCALE, "1", "min")).toBe("1 min");
    expect(formatDuration(LOCALE, "20", "min")).toBe("20 min");
    expect(formatDuration(LOCALE, "95.5", "min")).toBe("95 min, 30 sec");

    expect(formatDuration(LOCALE, "0.25", "h")).toBe("0 hr, 15 min");
    expect(formatDuration(LOCALE, "0.5", "h")).toBe("0 hr, 30 min");
    expect(formatDuration(LOCALE, "1", "h")).toBe("1 hr");
    expect(formatDuration(LOCALE, "20", "h")).toBe("20 hr");
    expect(formatDuration(LOCALE, "95.5", "h")).toBe("95 hr, 30 min");

    expect(formatDuration(LOCALE, "0", "d")).toBe("0 days");
    expect(formatDuration(LOCALE, "0.4", "d")).toBe("0 days, 9 hr");
    expect(formatDuration(LOCALE, "1", "d")).toBe("1 day");
    expect(formatDuration(LOCALE, "20", "d")).toBe("20 days");
    expect(formatDuration(LOCALE, "95.5", "d")).toBe("95 days, 12 hr");
    expect(formatDuration(LOCALE, "95.75", "d", 0)).toBe("96 days");
    expect(formatDuration(LOCALE, "95.75", "d", 2)).toBe("95 days, 18 hr");
  });

  it("does not lose a sub-unit to floating point error", () => {
    expect(formatDuration(LOCALE, "1.15", "h")).toBe("1 hr, 9 min");
    expect(formatDuration(LOCALE, "4.35", "h")).toBe("4 hr, 21 min");
    expect(formatDuration(LOCALE, "2.05", "min")).toBe("2 min, 3 sec");
    expect(formatDuration(LOCALE, "1.999", "h")).toBe("1 hr, 59 min");
  });

  it("formats negative durations", () => {
    expect(formatDuration(LOCALE, "-5", "h")).toBe("-5 hr");
    expect(formatDuration(LOCALE, "-1.25", "h")).toBe("-1 hr, 15 min");
    expect(formatDuration(LOCALE, "-0.5", "h")).toBe("-0 hr, 30 min");
    expect(formatDuration(LOCALE, "-1.15", "h")).toBe("-1 hr, 9 min");
    expect(formatDuration(LOCALE, "-1.999", "h")).toBe("-1 hr, 59 min");
    expect(formatDuration(LOCALE, "-0.001", "h")).toBe("0 hr");
    expect(formatDuration(LOCALE, "-0.25", "min")).toBe("-0 min, 15 sec");
    expect(formatDuration(LOCALE, "-1.5", "d")).toBe("-1 day, 12 hr");
  });

  it("does not pre-round decimal places before splitting sub-units", () => {
    expect(formatDuration(LOCALE, String(2 / 60), "h", 2)).toBe("0 hr, 2 min");
    expect(formatDuration(LOCALE, String(2 / 60), "h", 6)).toBe("0 hr, 2 min");
    expect(formatDuration(LOCALE, String(10 / 60), "h", 1)).toBe(
      "0 hr, 10 min"
    );
    expect(formatDuration(LOCALE, String(2 / 60), "min", 2)).toBe(
      "0 min, 2 sec"
    );
    expect(formatDuration(LOCALE, String(1 / 24), "d", 2)).toBe("0 days, 1 hr");
    expect(formatDuration(LOCALE, "95.75", "d", 1)).toBe("95 days, 18 hr");
  });

  it("formats localized durations with short units", () => {
    const locale = { ...LOCALE, language: "pl" };
    expect(formatDuration(locale, "43", "min")).toBe("43 min");
    expect(formatDuration(locale, "43.5", "min")).toBe("43 min i 30 sek.");
  });

  it("throws error for invalid duration unit", () => {
    expect(() => formatDuration(LOCALE, "1", "invalid_unit" as any)).toThrow(
      "Invalid duration unit"
    );
  });
});

describe("formatDurationLong", () => {
  it("formats long duration", () => {
    const duration = { days: 1, hours: 2, minutes: 3, seconds: 4 };
    expect(formatDurationLong(LOCALE, duration)).toBe(
      "1 day, 2 hours, 3 minutes, 4 seconds"
    );
  });
});

describe("formatDurationNarrow", () => {
  it("formats narrow duration", () => {
    const duration = { days: 1, hours: 2, minutes: 3, seconds: 4 };
    expect(formatDurationNarrow(LOCALE, duration)).toBe("1d 2h 3m 4s");
  });

  it("only formats units that are present", () => {
    expect(formatDurationNarrow(LOCALE, { hours: 1, minutes: 30 })).toBe(
      "1h 30m"
    );
    expect(formatDurationNarrow(LOCALE, { seconds: 45 })).toBe("45s");
  });
});

describe("formatDurationDigital", () => {
  it("formats digital duration", () => {
    const duration = { hours: 1, minutes: 2, seconds: 3 };
    expect(formatDurationDigital(LOCALE, duration)).toBe("1:02:03");
  });
});

describe("formatNumericDuration", () => {
  it("formats numeric duration", () => {
    const duration = { days: 1, hours: 2, minutes: 3, seconds: 4 };
    expect(formatNumericDuration(LOCALE, duration)).toBe("1 day 2:03:04");
  });

  it("formats duration with only days", () => {
    const duration = { days: 1 };
    expect(formatNumericDuration(LOCALE, duration)).toBe("1 day 0:00:00");
  });

  it("formats duration with only hours", () => {
    const duration = { hours: 1 };
    expect(formatNumericDuration(LOCALE, duration)).toBe("1:00:00");
  });

  it("formats duration with only minutes", () => {
    const duration = { minutes: 1 };
    expect(formatNumericDuration(LOCALE, duration)).toBe("1:00");
  });

  it("formats duration with only seconds", () => {
    const duration = { seconds: 1 };
    expect(formatNumericDuration(LOCALE, duration)).toBe("1 second");
  });

  it("formats duration with only milliseconds", () => {
    const duration = { milliseconds: 1 };
    expect(formatNumericDuration(LOCALE, duration)).toBe("1 millisecond");
  });

  it("should not format duration with 0", () => {
    const duration = {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      milliseconds: 0,
    };
    expect(formatNumericDuration(LOCALE, duration)).toBe(null);
  });
});
