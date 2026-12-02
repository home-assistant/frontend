import "@formatjs/intl-numberformat/polyfill-force";
import "@formatjs/intl-numberformat/locale-data/en.js";
import { assert, describe, it } from "vitest";

import { formatNumber } from "../../../src/common/number/format_number";
import {
  type FrontendLocaleData,
  NumberFormat,
  TimeFormat,
  FirstWeekday,
  DateFormat,
  TimeZone,
} from "../../../src/data/translation";

describe("formatNumber with the Intl polyfill", () => {
  const germanLocale: FrontendLocaleData = {
    language: "de",
    number_format: NumberFormat.language,
    time_format: TimeFormat.language,
    date_format: DateFormat.language,
    time_zone: TimeZone.local,
    first_weekday: FirstWeekday.language,
  };

  it("Uses the language's format once its locale data has loaded", async () => {
    // Without German locale data the polyfill falls back to English
    assert.strictEqual(formatNumber(1234.5, germanLocale), "1,234.5");

    await import("@formatjs/intl-numberformat/locale-data/de.js");

    assert.strictEqual(formatNumber(1234.5, germanLocale), "1.234,5");
  });
});
