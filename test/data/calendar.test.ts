import { afterEach, describe, expect, it, vi } from "vitest";
import type { AlternateDate } from "../../src/data/calendar";
import {
  alternateDateRange,
  calendarDateKey,
  formatAlternateDate,
  getCalendarColors,
  normalizeSubscriptionEventData,
} from "../../src/data/calendar";

const style = {
  getPropertyValue: (prop: string) => (prop === "--color-1" ? "#4269d0" : ""),
} as CSSStyleDeclaration;

describe("getCalendarColors", () => {
  it("picks dark text for a light background", () => {
    expect(getCalendarColors("#ffe066", 0, style)).toEqual({
      backgroundColor: "#ffe066",
      textColor: "#000000",
    });
  });

  it("picks light text for a dark background", () => {
    expect(getCalendarColors("#00679e", 0, style)).toEqual({
      backgroundColor: "#00679e",
      textColor: "#ffffff",
    });
  });

  it("falls back to the color for the index", () => {
    expect(getCalendarColors(undefined, 0, style)).toEqual({
      backgroundColor: "#4269d0",
      textColor: "#ffffff",
    });
    expect(getCalendarColors("not a color", 0, style).backgroundColor).toBe(
      "#4269d0"
    );
  });

  it("reads a theme color from the element it is rendered on", () => {
    const themed = {
      getPropertyValue: (prop: string) =>
        prop === "--blue-color" ? "#ffe066" : "",
    } as CSSStyleDeclaration;
    // Resolving against the document instead would read the named color blue
    expect(getCalendarColors("blue", 0, themed)).toEqual({
      backgroundColor: "var(--blue-color)",
      textColor: "#000000",
    });
  });

  it("leaves the text color unset for a background it cannot measure", () => {
    const empty = {
      getPropertyValue: () => "",
    } as unknown as CSSStyleDeclaration;
    expect(getCalendarColors(undefined, 0, empty).textColor).toBeUndefined();
    expect(
      getCalendarColors("color-mix(in srgb, white 90%, black)", 0, style)
        .textColor
    ).toBeUndefined();
    expect(
      getCalendarColors("rgba(255, 255, 255, 0.1)", 0, style).textColor
    ).toBeUndefined();
  });
});

describe("normalizeSubscriptionEventData", () => {
  it("leaves the event text color empty when the calendar has none", () => {
    const event = normalizeSubscriptionEventData(
      { summary: "Event", start: "2026-10-15", end: "2026-10-16" },
      { entity_id: "calendar.home", backgroundColor: "rgba(0, 0, 0, 0.1)" }
    );
    expect(event?.contrastColor).toBe("");
  });
});

describe("calendarDateKey", () => {
  it("uses the calendar time zone, not the browser's", () => {
    expect(
      calendarDateKey(new Date("2026-02-17T22:00:00Z"), "Asia/Beirut")
    ).toBe("2026-02-18");
    expect(calendarDateKey(new Date("2026-02-17T22:00:00Z"), "UTC")).toBe(
      "2026-02-17"
    );
  });

  it("keeps midnight on its own day across a DST change", () => {
    expect(
      calendarDateKey(new Date("2026-03-08T05:00:00Z"), "America/New_York")
    ).toBe("2026-03-08");
    expect(
      calendarDateKey(new Date("2026-03-09T04:00:00Z"), "America/New_York")
    ).toBe("2026-03-09");
  });
});

describe("calendarDateKey without en-CA locale data", () => {
  // The Intl polyfill can lack en-CA and fall back to another locale's format
  const fallBackTo = (locale: string) => {
    const realDateTimeFormat = Intl.DateTimeFormat;
    return vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function (
      _locales,
      options
    ) {
      return new realDateTimeFormat(locale, options);
    } as typeof Intl.DateTimeFormat);
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the YYYY-MM-DD order", () => {
    fallBackTo("en-US");
    expect(
      calendarDateKey(new Date("2026-02-18T12:00:00Z"), "Europe/Paris")
    ).toBe("2026-02-18");
  });

  it("keeps Latin digits", () => {
    fallBackTo("ar-EG");
    expect(
      calendarDateKey(new Date("2026-02-18T12:00:00Z"), "Asia/Dubai")
    ).toBe("2026-02-18");
  });
});

describe("alternateDateRange", () => {
  it("covers every visible day of a six-week month grid", () => {
    expect(
      alternateDateRange(
        new Date("2026-01-31T22:00:00Z"),
        new Date("2026-03-14T22:00:00Z"),
        "Asia/Beirut"
      )
    ).toEqual({ start: "2026-02-01", end: "2026-03-14" });
  });
});

describe("formatAlternateDate", () => {
  const ramadan9: AlternateDate = {
    calendar_id: "hijri",
    year: 1447,
    month: 9,
    day: 1,
    month_code: "M09",
    month_name: "Ramadan",
    text: "1 Ramadan 1447 AH",
  };

  it("formats day and month numbers", () => {
    expect(formatAlternateDate(ramadan9, "d/m", "en")).toBe("(1/9)");
  });

  it("formats day and month name", () => {
    expect(formatAlternateDate(ramadan9, "d_month", "en")).toBe("(1 Ramadan)");
  });

  it("uses the digits of the locale", () => {
    expect(formatAlternateDate(ramadan9, "d/m", "ar-EG")).toBe("(١/٩)");
  });
});
