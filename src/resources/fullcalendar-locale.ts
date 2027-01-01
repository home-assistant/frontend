// FullCalendar looks a locale up by the lowercased code, then by its shorter
// prefixes. These Home Assistant languages have a different code in
// FullCalendar, or would match a locale written in another script.
const FULLCALENDAR_LOCALES: Record<string, string> = {
  hy: "hy-am",
  // FullCalendar's "sr" is Latin, so sr-Latn already matches it
  sr: "sr-cyrl",
  ta: "ta-in",
  "zh-Hans": "zh-cn",
  "zh-Hant": "zh-tw",
};

export const fullCalendarLocale = (language: string): string =>
  FULLCALENDAR_LOCALES[language] ?? language;
