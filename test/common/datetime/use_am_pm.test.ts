import { afterEach, describe, expect, it, vi } from "vitest";
import { TimeFormat } from "../../../src/data/translation";
import { useAmPm } from "../../../src/common/datetime/use_am_pm";
import { mockLocale } from "../../fixtures/hass";

describe("useAmPm", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should return true for am_pm format", () => {
    const locale = { time_format: TimeFormat.am_pm } as any;
    expect(useAmPm(locale)).toBe(true);
  });

  it("should return false for 24_hour format", () => {
    const locale = { time_format: TimeFormat.twenty_four } as any;
    expect(useAmPm(locale)).toBe(false);
  });

  it("should return true for language format with 12-hour clock", () => {
    const locale = {
      time_format: TimeFormat.language,
      language: "en-US",
    } as any;
    expect(useAmPm(locale)).toBe(true);
  });

  it("should return true for a 12-hour clock language with its own digits", () => {
    const locale = {
      ...mockLocale,
      time_format: TimeFormat.language,
      language: "bn",
    };
    expect(useAmPm(locale)).toBe(true);
  });

  it("should use the browser locale, not the language, for system format", () => {
    // Stand in for a Bengali browser: the default locale is used when none is given
    const REAL_DATE_TIME_FORMAT = Intl.DateTimeFormat;
    function bengaliByDefault(
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions
    ) {
      return new REAL_DATE_TIME_FORMAT(locales ?? "bn", options);
    }
    vi.spyOn(Intl, "DateTimeFormat").mockImplementation(bengaliByDefault);
    const locale = {
      ...mockLocale,
      time_format: TimeFormat.system,
      language: "fr",
    };
    expect(useAmPm(locale)).toBe(true);
  });

  it("should return false for language format with 24-hour clock", () => {
    const locale = {
      time_format: TimeFormat.language,
      language: "fr-FR",
    } as any;
    expect(useAmPm(locale)).toBe(false);
  });
});
