import "@formatjs/intl-numberformat/polyfill-force";
import "@formatjs/intl-numberformat/locale-data/en.js";
import { afterAll, assert, beforeAll, describe, it, vi } from "vitest";

import { formatNumber } from "../../../src/common/number/format_number";
import {
  type FrontendLocaleData,
  NumberFormat,
  TimeFormat,
  FirstWeekday,
  DateFormat,
  TimeZone,
} from "../../../src/data/translation";
import { polyfillLocaleData } from "../../../src/resources/polyfills/locale-data-polyfill";

// Captures the data a FormatJS locale data module adds, so the fetch stub can
// serve it like the frontend serves its locale-data JSON files
const captureLocaleData = async (load: () => Promise<unknown>) => {
  const intl = Intl.NumberFormat as any;
  const addLocaleData = intl.__addLocaleData;
  let data: unknown;
  intl.__addLocaleData = (localeData: unknown) => {
    data = localeData;
  };
  try {
    await load();
  } finally {
    intl.__addLocaleData = addLocaleData;
  }
  return data;
};

const localeOptions = (
  language: string,
  numberFormat: NumberFormat
): FrontendLocaleData => ({
  language,
  number_format: numberFormat,
  time_format: TimeFormat.language,
  date_format: DateFormat.language,
  time_zone: TimeZone.local,
  first_weekday: FirstWeekday.language,
});

// The polyfill keeps the locale data it has been given, so these tests share
// it: each one loads data only for locales no earlier test needs unloaded.
describe("formatNumber with the Intl polyfill", () => {
  beforeAll(async () => {
    const localeData: Record<string, unknown> = {
      de: await captureLocaleData(
        () => import("@formatjs/intl-numberformat/locale-data/de.js")
      ),
      "de-CH": await captureLocaleData(
        () => import("@formatjs/intl-numberformat/locale-data/de-CH.js")
      ),
      es: await captureLocaleData(
        () => import("@formatjs/intl-numberformat/locale-data/es.js")
      ),
    };
    vi.stubGlobal("fetch", async (url: string) => {
      const match = /\/intl-numberformat\/(.+)\.json$/.exec(url);
      const data = match ? localeData[match[1]] : undefined;
      return { ok: data !== undefined, json: async () => data };
    });
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("Uses the language's format once its locale data has loaded", async () => {
    const german = localeOptions("de", NumberFormat.language);
    const decimalComma = localeOptions("en", NumberFormat.decimal_comma);

    // Without German, Spanish or Italian data the polyfill falls back to English
    assert.strictEqual(formatNumber(1234.5, german), "1,234.5");
    assert.strictEqual(formatNumber(1234.5, decimalComma), "1,234.5");

    // Spanish is decimal_comma's second choice, and doesn't group 4 digits
    await polyfillLocaleData("es");
    assert.strictEqual(formatNumber(1234.5, decimalComma), "1234,5");

    await polyfillLocaleData("de");
    assert.strictEqual(formatNumber(1234.5, german), "1.234,5");
    assert.strictEqual(formatNumber(1234.5, decimalComma), "1.234,5");
  });

  it("Uses a regional variant's format once its locale data has loaded", async () => {
    await polyfillLocaleData("de");
    const swissGerman = localeOptions("de-CH", NumberFormat.language);

    // With only German data the polyfill falls back to German
    assert.strictEqual(formatNumber(1234.5, swissGerman), "1.234,5");

    await polyfillLocaleData("de-CH");
    assert.strictEqual(formatNumber(1234.5, swissGerman), "1'234.5");
  });
});
