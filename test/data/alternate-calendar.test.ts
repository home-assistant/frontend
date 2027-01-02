import { afterEach, describe, expect, it, vi } from "vitest";
import type { AlternateDate } from "../../src/data/alternate-calendar";
import {
  ALTERNATE_CALENDARS,
  alternateCalendarName,
  alternateDate,
  formatAlternateLabel,
  supportedAlternateCalendars,
} from "../../src/data/alternate-calendar";
import type { FrontendLocaleData } from "../../src/data/translation";
import {
  DateFormat,
  FirstWeekday,
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../../src/data/translation";

const locale = (
  language: string,
  date_format: DateFormat,
  date_format_custom?: string
): FrontendLocaleData => ({
  language,
  number_format: NumberFormat.language,
  time_format: TimeFormat.language,
  date_format,
  date_format_custom,
  first_weekday: FirstWeekday.language,
  time_zone: TimeZone.local,
});

describe("alternateDate", () => {
  it("converts a day to Umm al-Qura", () => {
    expect(alternateDate("2026-12-26", "islamic-umalqura", "en")).toMatchObject(
      {
        calendarId: "islamic-umalqura",
        day: "17",
        month: "7",
        monthName: "Rajab",
        text: "Rajab 17, 1448 AH",
      }
    );
  });

  it("keeps the Hebrew month name where CLDR has no month number", () => {
    expect(alternateDate("2026-12-26", "hebrew", "en")).toMatchObject({
      day: "16",
      month: "Tevet",
      text: "16 Tevet 5787",
    });
  });

  it("tells the two Adar months of a Hebrew leap year apart", () => {
    expect(alternateDate("2027-02-20", "hebrew", "en")?.monthName).toBe(
      "Adar I"
    );
    expect(alternateDate("2027-03-20", "hebrew", "en")?.monthName).toBe(
      "Adar II"
    );
  });

  it("names Hebrew months, whose numbers shift in leap years", () => {
    // ICU numbers them by position in the year: Nisan is 8 in a leap year
    // (5787) and 7 in a common year (5786)
    const leapYear = alternateDate("2027-04-10", "hebrew", "de")!;
    const commonYear = alternateDate("2026-04-10", "hebrew", "de")!;
    expect(leapYear.month).toBe(leapYear.monthName);
    expect(commonYear.month).toBe(commonYear.monthName);
    expect(leapYear.month).toBe(commonYear.month);
    expect(
      formatAlternateLabel(leapYear, "numeric", locale("de", DateFormat.DMY))
    ).toBe(`(3 ${leapYear.monthName})`);
  });

  it("takes English Hebrew month names where the language has none", () => {
    // ICU writes the month's position (06, 6月) instead, which shifts in
    // leap years
    for (const language of ["zh-Hans", "ja"]) {
      for (const day of ["2027-02-20", "2027-04-10"]) {
        const date = alternateDate(day, "hebrew", language)!;
        const english = alternateDate(day, "hebrew", "en")!;
        expect(date.monthName).toBe(english.monthName);
        expect(date.month).toBe(english.monthName);
        expect(date.text).toContain(english.monthName);
      }
    }
  });

  it("names the Hebrew month in the full date", () => {
    // Some languages write the month's position in the full date even when
    // they have month names
    for (const language of ["zh-Hans", "ja", "zh-Hant", "ko", "sk", "vi"]) {
      const date = alternateDate("2027-02-20", "hebrew", language)!;
      expect(date.monthName).not.toMatch(/^\p{Nd}/u);
      expect(date.text).toContain(date.monthName);
    }
  });

  it("marks a Chinese leap month", () => {
    expect(alternateDate("2025-08-20", "chinese", "en")).toMatchObject({
      day: "27",
      month: "6bis",
    });
  });

  it("converts a day to the Persian calendar", () => {
    expect(alternateDate("2026-12-26", "persian", "en")).toMatchObject({
      day: "5",
      month: "10",
    });
  });

  it("writes the full date without month codes or years", () => {
    // Without Chinese month names, German ICU writes "27. M06bis yi-si" and
    // Arabic "2025(yi-si) M06bis 27". The text uses the month number and no
    // year: next to a number month, a Gregorian year reads like a Gregorian
    // date ("27. 6 2025")
    for (const calendarId of ["chinese", "dangi"]) {
      for (const language of ["de", "ar"]) {
        const date = alternateDate("2025-08-20", calendarId, language)!;
        expect(date.text).not.toMatch(/M\d/);
        expect(date.text).not.toMatch(/\p{Ll}+-\p{Ll}+/u);
        expect(date.text).toContain(date.month);
        expect(date.text).not.toMatch(/\p{Nd}{4}/u);
      }
    }
  });

  it("gives text in a language without month names for the calendar", () => {
    const date = alternateDate("2026-12-26", "chinese", "ar");
    expect(date?.day).toBeTruthy();
    expect(date?.month).toBeTruthy();
    expect(date?.monthName).toBeTruthy();
    expect(date?.text).toBeTruthy();
  });

  it("returns nothing for a day that is not YYYY-MM-DD", () => {
    expect(alternateDate("not-a-day", "hebrew", "en")).toBeUndefined();
    expect(alternateDate("2026-02-30", "hebrew", "en")).toBeUndefined();
  });

  it("returns nothing for a calendar it does not offer", () => {
    expect(alternateDate("2026-12-26", "klingon", "en")).toBeUndefined();
  });
});

describe("Chinese and Korean dates", () => {
  // Official dates (Hong Kong Observatory, KASI) that ICU, and so Intl in
  // Chrome and Edge, puts on another day of the month (ICU-23469)
  const OFFICIAL = {
    "2027-02-06|chinese": { monthCode: "M01", day: 1, year: 2027 },
    "2030-02-02|chinese": { monthCode: "M12", day: 30, year: 2029 },
    "2017-02-26|dangi": { monthCode: "M02", day: 1, year: 2017 },
  };

  type Lunar = (typeof OFFICIAL)[keyof typeof OFFICIAL];

  // Bound functions print as [native code], like a browser's own Temporal
  const nativeLooking = <T extends object>(statics: T) =>
    Object.assign((() => undefined).bind(null), statics);

  // A Temporal that knows only the given dates; any other day throws, so
  // the date of that day comes from Intl
  const fakeTemporal = (known: Record<string, Lunar>) => ({
    PlainDate: nativeLooking({
      from: (day: string) => ({
        withCalendar: (calendarId: string) => {
          const date = known[`${day}|${calendarId}`];
          if (!date) {
            throw new RangeError(`no date for ${day}`);
          }
          return date;
        },
      }),
    }),
  });

  const loadWith = async (temporal: unknown) => {
    vi.stubGlobal("Temporal", temporal);
    vi.resetModules();
    return import("../../src/data/alternate-calendar");
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  const en = locale("en", DateFormat.DMY);
  const de = locale("de", DateFormat.DMY);

  // The Intl-only date of a day near `day` that Intl writes as the given
  // English numeric month and day
  const intlDayWritten = (
    intlOnly: Awaited<ReturnType<typeof loadWith>>,
    day: string,
    calendarId: string,
    month: string,
    date: string
  ) => {
    const start = Date.parse(`${day}T12:00:00Z`);
    for (let offset = -3; offset <= 3; offset++) {
      const near = new Date(start + offset * 86400000)
        .toISOString()
        .slice(0, 10);
      const result = intlOnly.alternateDate(near, calendarId, "en")!;
      if (result.month === month && result.day === date) {
        return result;
      }
    }
    return undefined;
  };

  it("takes Chinese New Year 2027 from Temporal", async () => {
    const intlOnly = await loadWith(undefined);
    const newYear = intlDayWritten(intlOnly, "2027-02-06", "chinese", "1", "1");
    const fixed = await loadWith(fakeTemporal(OFFICIAL));
    const date = fixed.alternateDate("2027-02-06", "chinese", "en")!;
    expect(date).toMatchObject({ day: "1", month: "1" });
    expect(fixed.formatAlternateLabel(date, "numeric", en)).toBe("(1/1)");
    // Month name, year and full date are the ones Intl writes for that day
    expect(date.monthName).toBe(newYear?.monthName);
    expect(date.text).toBe(newYear?.text);
    expect(date.text).toContain("2027");
  });

  it("takes the 30th day of a month Intl ends a day early", async () => {
    const intlOnly = await loadWith(undefined);
    const day29 = intlOnly.alternateDate("2030-02-01", "chinese", "en")!;
    const fixed = await loadWith(fakeTemporal(OFFICIAL));
    const date = fixed.alternateDate("2030-02-02", "chinese", "en")!;
    expect(date).toMatchObject({ day: "30", month: "12" });
    expect(date.monthName).toBe(day29.monthName);
    // The Twelfth Month 30 of 2029: day 29's text with the day changed
    expect(date.text).toBe(day29.text.replace("29", "30"));
    expect(fixed.formatAlternateLabel(date, "numeric", en)).toBe("(30/12)");
    const german = fixed.alternateDate("2030-02-02", "chinese", "de")!;
    expect(fixed.formatAlternateLabel(german, "numeric", de)).toBe("(30.12)");
    expect(german.text).not.toMatch(/M\d/);
    expect(german.text).toMatch(/^30\b/);
  });

  it("takes the Korean second month of 2017 from Temporal", async () => {
    const intlOnly = await loadWith(undefined);
    const firstDay = intlDayWritten(intlOnly, "2017-02-26", "dangi", "2", "1");
    const fixed = await loadWith(fakeTemporal(OFFICIAL));
    const date = fixed.alternateDate("2017-02-26", "dangi", "en")!;
    expect(date).toMatchObject({ day: "1", month: "2" });
    expect(fixed.formatAlternateLabel(date, "numeric", en)).toBe("(1/2)");
    expect(date.monthName).toBe(firstDay?.monthName);
    expect(date.text).toBe(firstDay?.text);
  });

  it("moves the leap month where Temporal puts it", async () => {
    // Officially 1917 has a leap second month; ICU makes the third month
    // the leap month instead
    const fixed = await loadWith(
      fakeTemporal({
        ...OFFICIAL,
        "1917-04-01|chinese": { monthCode: "M02L", day: 10, year: 1917 },
        "1917-05-01|chinese": { monthCode: "M03", day: 11, year: 1917 },
      })
    );
    const leap = fixed.alternateDate("1917-04-01", "chinese", "en")!;
    expect(leap).toMatchObject({ day: "10", month: "2bis" });
    expect(fixed.formatAlternateLabel(leap, "named", en)).toBe("(10/2bis)");
    expect(leap.text).toContain("1917");
    const common = fixed.alternateDate("1917-05-01", "chinese", "en")!;
    expect(common).toMatchObject({ day: "11", month: "3" });
    expect(common.text).not.toContain("bis");
    expect(common.text).toContain("1917");
  });

  it("uses a native Temporal for every day", async () => {
    const native = (globalThis as { Temporal?: unknown }).Temporal;
    if (!native) {
      // Node before 26 has no Temporal; the fake ones above cover the logic
      return;
    }
    const intlOnly = await loadWith(undefined);
    const fixed = await loadWith(native);
    for (const [key, official] of Object.entries(OFFICIAL)) {
      const [day, calendarId] = key.split("|");
      expect(fixed.alternateDate(day, calendarId, "en")).toMatchObject({
        day: String(official.day),
        month: String(Number(official.monthCode.slice(1))),
      });
    }
    // Wherever Intl already agrees with Temporal, nothing changes
    const temporal = native as {
      PlainDate: {
        from: (day: string) => {
          withCalendar: (id: string) => { monthCode: string; day: number };
        };
      };
    };
    let compared = 0;
    for (let year = 2020; year <= 2035; year++) {
      for (let month = 1; month <= 12; month++) {
        for (const date of [1, 15]) {
          const day = `${year}-${String(month).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
          for (const calendarId of ["chinese", "dangi"]) {
            const lunar = temporal.PlainDate.from(day).withCalendar(calendarId);
            const english = intlOnly.alternateDate(day, calendarId, "en")!;
            const leap = lunar.monthCode.endsWith("L") ? "bis" : "";
            if (
              english.day !== String(lunar.day) ||
              english.month !== `${Number(lunar.monthCode.slice(1, 3))}${leap}`
            ) {
              continue;
            }
            for (const language of ["en", "de", "zh-Hans", "ko", "ja", "ar"]) {
              expect(fixed.alternateDate(day, calendarId, language)).toEqual(
                intlOnly.alternateDate(day, calendarId, language)
              );
              compared++;
            }
          }
        }
      }
    }
    expect(compared).toBeGreaterThan(2000);
  });

  it("ignores a Temporal that is a polyfill", async () => {
    // temporal-polyfill computes these calendars from Intl, so it brings
    // the same wrong dates back
    const { Temporal: polyfill } = await import("temporal-polyfill");
    const intlOnly = await loadWith(undefined);
    const polyfilled = await loadWith(polyfill);
    for (const key of Object.keys(OFFICIAL)) {
      const [day, calendarId] = key.split("|");
      expect(polyfilled.alternateDate(day, calendarId, "en")).toEqual(
        intlOnly.alternateDate(day, calendarId, "en")
      );
    }
  });

  it("ignores a Temporal that misses an official date", async () => {
    const intlOnly = await loadWith(undefined);
    const wrong = await loadWith(
      fakeTemporal({
        ...OFFICIAL,
        "2027-02-06|chinese": { monthCode: "M12", day: 30, year: 2026 },
        "2027-03-01|chinese": { monthCode: "M02", day: 1, year: 2027 },
      })
    );
    expect(wrong.alternateDate("2027-03-01", "chinese", "en")).toEqual(
      intlOnly.alternateDate("2027-03-01", "chinese", "en")
    );
  });

  it("leaves other calendars to Intl", async () => {
    const intlOnly = await loadWith(undefined);
    const fixed = await loadWith(
      fakeTemporal({
        ...OFFICIAL,
        "2026-12-26|hebrew": { monthCode: "M01", day: 1, year: 5787 },
      })
    );
    expect(fixed.alternateDate("2026-12-26", "hebrew", "en")).toEqual(
      intlOnly.alternateDate("2026-12-26", "hebrew", "en")
    );
  });
});

describe("supportedAlternateCalendars", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("offers every curated calendar when the browser has them", () => {
    expect(supportedAlternateCalendars()).toEqual([...ALTERNATE_CALENDARS]);
  });

  it("hides calendars the browser resolves to Gregorian", async () => {
    // Like the formatjs polyfill, which falls back to gregory
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
      calendar: "gregory",
    } as Intl.ResolvedDateTimeFormatOptions);
    vi.resetModules();
    const fresh = await import("../../src/data/alternate-calendar");
    expect(fresh.supportedAlternateCalendars()).toEqual([]);
    expect(fresh.isCalendarSupported("coptic")).toBe(false);
    expect(fresh.alternateDate("2026-12-26", "coptic", "en")).toBeUndefined();
  });
});

describe("alternateCalendarName", () => {
  it("names the calendar in the UI language", () => {
    expect(alternateCalendarName("islamic-umalqura", "en")).toBe(
      "Hijri Calendar (Umm al-Qura)"
    );
    expect(alternateCalendarName("hebrew", "ar")).toBe("التقويم العبري");
  });
});

describe("formatAlternateLabel", () => {
  const rajab: AlternateDate = {
    calendarId: "islamic-umalqura",
    day: "17",
    month: "7",
    separator: "/",
    monthName: "Rajab",
    text: "Rajab 17, 1448 AH",
  };

  it("writes the day and month name", () => {
    expect(
      formatAlternateLabel(rajab, "named", locale("en", DateFormat.DMY))
    ).toBe("(17 Rajab)");
  });

  it("orders the numbers by the date format", () => {
    const numeric = (l: FrontendLocaleData) =>
      formatAlternateLabel(rajab, "numeric", l);
    expect(numeric(locale("en", DateFormat.DMY))).toBe("(17/7)");
    expect(numeric(locale("en", DateFormat.MDY))).toBe("(7/17)");
    expect(numeric(locale("en", DateFormat.YMD))).toBe("(7/17)");
  });

  it("follows the language when the date format does", () => {
    expect(
      formatAlternateLabel(rajab, "numeric", locale("en", DateFormat.language))
    ).toBe("(7/17)");
    expect(
      formatAlternateLabel(
        rajab,
        "numeric",
        locale("en-GB", DateFormat.language)
      )
    ).toBe("(17/7)");
  });

  it("follows the order of a custom date format", () => {
    expect(
      formatAlternateLabel(
        rajab,
        "numeric",
        locale("en", DateFormat.custom, "DD.MM.YYYY")
      )
    ).toBe("(17/7)");
    expect(
      formatAlternateLabel(
        rajab,
        "numeric",
        locale("en-GB", DateFormat.custom, "YYYY-MM-DD")
      )
    ).toBe("(7/17)");
  });

  it("falls back to the language for a missing or invalid custom format", () => {
    expect(
      formatAlternateLabel(rajab, "numeric", locale("de", DateFormat.custom))
    ).toBe("(17/7)");
    expect(
      formatAlternateLabel(
        rajab,
        "numeric",
        locale("en", DateFormat.custom, "garbage")
      )
    ).toBe("(7/17)");
  });

  it("writes the month name when CLDR gives no month number", () => {
    const tevet = alternateDate("2026-12-26", "hebrew", "en")!;
    expect(
      formatAlternateLabel(tevet, "numeric", locale("en", DateFormat.DMY))
    ).toBe("(16 Tevet)");
  });

  it("writes numbers when the language has no month name", () => {
    // ICU falls back to month codes like M06bis for Chinese months in German
    const leap = alternateDate("2025-08-20", "chinese", "de")!;
    expect(
      formatAlternateLabel(leap, "named", locale("de", DateFormat.DMY))
    ).toBe("(27.6bis)");
  });

  it("writes numbers when the month name is only a number", () => {
    // Simplified Chinese has no Persian month names, so ICU writes "10"
    // as the month name
    const date = alternateDate("2026-12-26", "persian", "zh-Hans")!;
    const zh = locale("zh-Hans", DateFormat.DMY);
    expect(formatAlternateLabel(date, "named", zh)).toBe(
      formatAlternateLabel(date, "numeric", zh)
    );
  });

  it("writes numbers for a leap month named only by a marker", () => {
    // English ICU writes "Sixth Monthbis" for a Chinese leap month
    const leap = alternateDate("2025-08-20", "chinese", "en")!;
    expect(
      formatAlternateLabel(leap, "named", locale("en", DateFormat.DMY))
    ).toBe("(27/6bis)");
  });

  it("keeps a Hebrew month name that starts with a digit", () => {
    // Latvian names Adar I "1. adars"
    const adar = alternateDate("2027-02-20", "hebrew", "lv")!;
    const lv = locale("lv", DateFormat.DMY);
    const named = `(${adar.day} ${adar.monthName})`;
    expect(formatAlternateLabel(adar, "named", lv)).toBe(named);
    expect(formatAlternateLabel(adar, "numeric", lv)).toBe(named);
  });

  it("keeps the separator of the language, with its direction mark", () => {
    // Arabic writes the day on the right, like the rest of the interface
    const date = alternateDate("2026-12-26", "islamic-umalqura", "ar")!;
    expect(
      formatAlternateLabel(date, "numeric", locale("ar", DateFormat.language))
    ).toBe("(17\u200f/7)");
  });

  it("keeps a leap month marker in numbers", () => {
    const leap = alternateDate("2025-08-20", "chinese", "en")!;
    expect(
      formatAlternateLabel(leap, "numeric", locale("en", DateFormat.DMY))
    ).toBe("(27/6bis)");
  });
});
