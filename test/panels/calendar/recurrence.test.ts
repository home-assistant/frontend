import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DateFormat,
  FirstWeekday,
  NumberFormat,
  TimeFormat,
  TimeZone,
  type FrontendLocaleData,
} from "../../../src/data/translation";
import { demoConfig } from "../../../src/fake_data/demo_config";
import { renderRRuleAsText } from "../../../src/panels/calendar/recurrence";

const locale: FrontendLocaleData = {
  language: "en",
  number_format: NumberFormat.language,
  time_format: TimeFormat.language,
  date_format: DateFormat.language,
  time_zone: TimeZone.local,
  first_weekday: FirstWeekday.language,
};

const localize = (key: string) => key.split(".").pop()!;

describe("renderRRuleAsText", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["2026-12-15T12:00:00Z", "20270615", "June 15, 2027"],
    ["2026-12-31T12:00:00Z", "20270615", "June 15, 2027"],
    ["2026-12-31T12:00:00Z", "20270228", "February 28, 2027"],
    ["2028-02-29T12:00:00Z", "20290210", "February 10, 2029"],
  ])("on %s shows the end date %s as %s", (now, until, expected) => {
    vi.setSystemTime(new Date(now));

    expect(
      renderRRuleAsText(
        localize,
        locale,
        demoConfig,
        `FREQ=WEEKLY;UNTIL=${until}`
      )
    ).toContain(expected);
  });
});
