import { describe, expect, it } from "vitest";
import {
  nextRelativeDateChange,
  relativeDate,
} from "../../../src/common/datetime/relative_time";
import { LOCAL_TIME_ZONE } from "../../../src/common/datetime/resolve-time-zone";
import type { FrontendLocaleData } from "../../../src/data/translation";
import {
  DateFormat,
  FirstWeekday,
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../../../src/data/translation";
import { demoConfig } from "../../../src/fake_data/demo_config";

const locale: FrontendLocaleData = {
  language: "en",
  number_format: NumberFormat.language,
  time_format: TimeFormat.language,
  date_format: DateFormat.language,
  first_weekday: FirstWeekday.monday,
  time_zone: TimeZone.server,
};

const calendarDate = (date: string) => new Date(`${date}T00:00:00Z`);

describe("relativeDate", () => {
  it.each([
    ["2026-12-03", "2026-12-03T00:01:00Z", "today"],
    ["2026-12-03", "2026-12-03T23:59:59Z", "today"],
    ["2026-12-04", "2026-12-03T23:59:59Z", "tomorrow"],
    ["2026-12-02", "2026-12-03T00:01:00Z", "yesterday"],
    ["2026-12-06", "2026-12-03T23:59:59Z", "in 3 days"],
    ["2026-11-30", "2026-12-03T00:01:00Z", "3 days ago"],
    ["2026-12-14", "2026-12-03T12:00:00Z", "in 2 weeks"],
    ["2026-10-03", "2026-12-03T12:00:00Z", "2 months ago"],
    ["2027-02-03", "2026-12-03T12:00:00Z", "in 2 months"],
    ["2024-12-03", "2026-12-03T12:00:00Z", "2 years ago"],
    ["2026-01-01", "2025-12-31T23:59:59Z", "tomorrow"],
    ["2011-12-30", "2011-12-29T23:59:59Z", "tomorrow"],
    ["2024-03-01", "2024-02-28T23:59:59Z", "in 2 days"],
    ["2024-02-29", "2024-03-01T00:01:00Z", "yesterday"],
  ])("formats calendar date %s relative to %s", (date, now, expected) => {
    expect(
      relativeDate(
        calendarDate(date),
        locale,
        { ...demoConfig, time_zone: "UTC" },
        new Date(now)
      )
    ).toBe(expected);
  });

  it.each([
    ["2026-12-03", "2026-12-03T00:30:00Z", "America/Los_Angeles", "tomorrow"],
    ["2026-12-03", "2026-12-03T15:30:00Z", "Asia/Tokyo", "yesterday"],
    ["2026-03-30", "2026-03-29T22:30:00Z", "Europe/Berlin", "today"],
    ["2026-10-25", "2026-10-25T23:30:00Z", "Europe/Berlin", "yesterday"],
    ["2026-03-30", "2026-03-28T23:30:00Z", "Europe/Berlin", "tomorrow"],
    ["2026-10-26", "2026-10-24T22:30:00Z", "Europe/Berlin", "tomorrow"],
  ])("uses the calendar in %s at %s (%s)", (date, now, timeZone, expected) => {
    expect(
      relativeDate(
        calendarDate(date),
        locale,
        { ...demoConfig, time_zone: timeZone },
        new Date(now)
      )
    ).toBe(expected);
  });

  it("uses the local profile timezone instead of the server timezone", () => {
    const now = new Date("2026-12-03T12:00:00Z");
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: LOCAL_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    expect(
      relativeDate(
        calendarDate(today),
        { ...locale, time_zone: TimeZone.local },
        { ...demoConfig, time_zone: "Pacific/Kiritimati" },
        now
      )
    ).toBe("today");
  });

  it.each([
    [FirstWeekday.monday, "5 days ago"],
    [FirstWeekday.sunday, "last week"],
  ])("respects first weekday %s", (firstWeekday, expected) => {
    expect(
      relativeDate(
        calendarDate("2021-02-02"),
        { ...locale, first_weekday: firstWeekday },
        { ...demoConfig, time_zone: "UTC" },
        new Date("2021-02-07T23:59:00Z")
      )
    ).toBe(expected);
  });

  it.each([
    ["2026-12-03", "heute"],
    ["2026-12-04", "morgen"],
    ["2026-12-06", "in 3 Tagen"],
    ["2026-10-03", "vor 2 Monaten"],
  ])("localizes %s in German", (date, expected) => {
    expect(
      relativeDate(
        calendarDate(date),
        { ...locale, language: "de" },
        { ...demoConfig, time_zone: "UTC" },
        new Date("2026-12-03T23:59:00Z")
      )
    ).toBe(expected);
  });
});

// Chrome < 95 and Safari < 15.4 lack "longOffset", which time zone aware date
// calculations need. A relative date that depends on it throws there.
describe("relativeDate without time zone offsets from Intl", () => {
  it("still computes calendar differences", () => {
    const realDateTimeFormat = Intl.DateTimeFormat;
    Intl.DateTimeFormat = new Proxy(realDateTimeFormat, {
      construct(target, args) {
        if (args[1]?.timeZoneName === "longOffset") {
          throw new RangeError("Invalid timeZoneName");
        }
        return Reflect.construct(target, args);
      },
    });
    try {
      const config = { ...demoConfig, time_zone: "Europe/Berlin" };
      const now = new Date("2026-12-03T12:00:00Z");
      expect(
        relativeDate(calendarDate("2026-12-04"), locale, config, now)
      ).toBe("tomorrow");
      expect(
        relativeDate(calendarDate("2026-12-14"), locale, config, now)
      ).toBe("in 2 weeks");
      expect(
        relativeDate(calendarDate("2027-02-03"), locale, config, now)
      ).toBe("in 2 months");
      expect(
        relativeDate(calendarDate("2024-12-03"), locale, config, now)
      ).toBe("2 years ago");
    } finally {
      Intl.DateTimeFormat = realDateTimeFormat;
    }
  });
});

// The dashboard waits until this moment before it computes a relative date
// again. If it is late, "tomorrow" stays on screen after midnight.
describe("nextRelativeDateChange", () => {
  it.each([
    ["2026-12-03T12:00:00Z", "UTC", "2026-12-04T00:00:00Z"],
    ["2026-12-03T22:30:00Z", "Europe/Berlin", "2026-12-03T23:00:00Z"],
    ["2026-12-03T23:30:00Z", "Europe/Berlin", "2026-12-04T23:00:00Z"],
    ["2026-12-03T12:00:00Z", "Asia/Tokyo", "2026-12-03T15:00:00Z"],
    // Days with a daylight saving time change are 23 or 25 hours long
    ["2026-03-29T10:00:00Z", "Europe/Berlin", "2026-03-29T22:00:00Z"],
    ["2026-10-25T10:00:00Z", "Europe/Berlin", "2026-10-25T23:00:00Z"],
  ])("after %s in %s is %s", (now, timeZone, expected) => {
    expect(
      nextRelativeDateChange(
        locale,
        { ...demoConfig, time_zone: timeZone },
        new Date(now)
      ).toISOString()
    ).toBe(new Date(expected).toISOString());
  });
});
