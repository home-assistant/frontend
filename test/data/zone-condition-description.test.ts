import type { HassEntityState } from "home-assistant-js-websocket";
import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";
import type { Condition } from "../../src/data/automation";
import { describeCondition } from "../../src/data/automation_i18n";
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

const entity = (entityId: string, name: string) => ({
  entity_id: entityId,
  state: "home",
  attributes: { friendly_name: name },
});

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
    "person.anne": entity("person.anne", "Anne"),
    "person.bob": entity("person.bob", "Bob"),
    "zone.home": entity("zone.home", "Home"),
    "zone.work": entity("zone.work", "Work"),
  },
} as unknown as HomeAssistant;

const formatters = {
  formatEntityName: (stateObj: HassEntityState) =>
    stateObj.attributes.friendly_name,
} as unknown as HomeAssistantFormatters;

describe("describing zone conditions", () => {
  // Home Assistant only passes the condition when every entity is in a zone
  it.each([
    ["zone.home", "If Anne and Bob are in Home zone"],
    [["zone.home", "zone.work"], "If Anne and Bob are in Home or Work zones"],
  ])("describes several entities in %j", (zone, expected) => {
    expect(
      describeCondition(
        {
          condition: "zone",
          entity_id: ["person.anne", "person.bob"],
          zone,
        } as Condition,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        formatters
      )
    ).toBe(expected);
  });
});
