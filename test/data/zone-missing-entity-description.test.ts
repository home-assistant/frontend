import type { HassEntityState } from "home-assistant-js-websocket";
import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";
import type { Condition, Trigger } from "../../src/data/automation";
import {
  describeCondition,
  describeTrigger,
} from "../../src/data/automation_i18n";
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
  states: {
    "person.anne": {
      entity_id: "person.anne",
      state: "home",
      attributes: { friendly_name: "Anne" },
    },
    "zone.home": {
      entity_id: "zone.home",
      state: "1",
      attributes: { friendly_name: "Home" },
    },
  },
} as unknown as HomeAssistant;

const formatters = {
  formatEntityName: (stateObj: HassEntityState) =>
    stateObj.attributes.friendly_name,
} as unknown as HomeAssistantFormatters;

// Entities that no longer exist are named by their ID, as they are when
// only one is configured
describe("describing zones with entities that don't exist", () => {
  it("keeps them in the entities of a zone trigger", () => {
    expect(
      describeTrigger(
        {
          trigger: "zone",
          entity_id: ["person.anne", "person.bob"],
          zone: "zone.home",
          event: "enter",
        } as Trigger,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        formatters
      )
    ).toBe("When Anne or person.bob enters Home zone");
  });

  it("keeps them in the zones of a zone condition", () => {
    expect(
      describeCondition(
        {
          condition: "zone",
          entity_id: "person.anne",
          zone: ["zone.home", "zone.work"],
        } as Condition,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        formatters
      )
    ).toBe("If Anne is in Home or zone.work zones");
  });
});
