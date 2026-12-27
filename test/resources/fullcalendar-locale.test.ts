import { Calendar } from "fullcalendar";
import listPlugin from "fullcalendar/list";
import allLocales from "fullcalendar/locales-all";
import { describe, expect, it } from "vitest";
import { fullCalendarLocale } from "../../src/resources/fullcalendar-locale";

// The text FullCalendar shows for a Home Assistant language
const allDayText = (language: string) =>
  new Calendar(document.createElement("div"), {
    plugins: [listPlugin],
    initialView: "listWeek",
    locales: allLocales,
    locale: fullCalendarLocale(language),
  }).getOption("allDayText");

const localeText = (code: string) =>
  allLocales.find((locale) => locale.code === code)!.allDayText;

describe("fullCalendarLocale", () => {
  it.each([
    ["zh-Hans", "zh-cn"],
    ["zh-Hant", "zh-tw"],
    ["hy", "hy-am"],
    ["ta", "ta-in"],
    ["sr", "sr-cyrl"],
    ["sr-Latn", "sr"],
    ["de", "de"],
    ["pt-BR", "pt-br"],
  ])("gives %s the FullCalendar %s locale", (language, code) => {
    expect(allDayText(language)).toBe(localeText(code));
  });

  // FullCalendar also formats dates with this code, so sr-Latn must stay
  // sr-Latn to keep them in Latin script
  it("keeps languages FullCalendar already matches", () => {
    expect(fullCalendarLocale("de")).toBe("de");
    expect(fullCalendarLocale("sr-Latn")).toBe("sr-Latn");
    expect(fullCalendarLocale("pt-BR")).toBe("pt-BR");
  });
});
