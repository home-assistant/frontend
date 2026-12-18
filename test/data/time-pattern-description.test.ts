import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";
import type { TimePatternTrigger } from "../../src/data/automation";
import { describeTrigger } from "../../src/data/automation_i18n";
import {
  DateFormat,
  FirstWeekday,
  NumberFormat,
  TimeFormat,
  TimeZone,
} from "../../src/data/translation";
import en from "../../src/translations/en.json";
import type { HomeAssistant, HomeAssistantFormatters } from "../../src/types";

type TranslationNode = string | { [key: string]: TranslationNode };

const localize = (key: string, values?: Record<string, unknown>) => {
  const message = key
    .split(".")
    .reduce<TranslationNode | undefined>(
      (translations, part) =>
        typeof translations === "object" ? translations[part] : undefined,
      en as TranslationNode
    );
  return typeof message === "string"
    ? (new IntlMessageFormat(message, "en").format(values) as string)
    : "";
};

const hass = {
  localize,
  locale: {
    language: "en",
    number_format: NumberFormat.language,
    time_format: TimeFormat.twenty_four,
    date_format: DateFormat.language,
    first_weekday: FirstWeekday.language,
    time_zone: TimeZone.local,
  },
  config: { time_zone: "Etc/UTC" },
  states: {},
} as unknown as HomeAssistant;

const formatters = {} as HomeAssistantFormatters;

const describeTimePattern = (pattern: Omit<TimePatternTrigger, "trigger">) =>
  describeTrigger(
    { trigger: "time_pattern", ...pattern },
    [],
    hass.localize,
    hass.locale,
    hass.config,
    hass.states,
    hass.entities,
    formatters
  );

const INITIAL = "When a time pattern matches";

describe("time pattern trigger description", () => {
  it("uses the initial description when nothing is set", () => {
    expect(describeTimePattern({})).toBe(INITIAL);
    expect(describeTimePattern({ minutes: "" })).toBe(INITIAL);
  });

  // YAML like `minutes: 0` is loaded as a number, which is falsy
  it.each<[Omit<TimePatternTrigger, "trigger">, string]>([
    [{ minutes: 0 }, "minutes"],
    [{ seconds: 0 }, "seconds"],
    [{ hours: 0, minutes: 0, seconds: 0 }, "hours, minutes and seconds"],
  ])("describes %j like its string values (%s)", (pattern) => {
    const asStrings = Object.fromEntries(
      Object.entries(pattern).map(([key, value]) => [key, String(value)])
    );
    const description = describeTimePattern(pattern);
    expect(description).not.toBe(INITIAL);
    expect(description).toBe(describeTimePattern(asStrings));
  });

  it("describes the minute of an hourly pattern", () => {
    expect(describeTimePattern({ minutes: 0 })).toMatch(
      /on the 0th minute of\s+every hour/
    );
  });
});
