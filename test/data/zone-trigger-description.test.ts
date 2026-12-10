import type { HassEntityState } from "home-assistant-js-websocket";
import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";
import type { Trigger } from "../../src/data/automation";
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

const describeRowTrigger = (trigger: Trigger) =>
  describeTrigger(
    trigger,
    [],
    hass.localize,
    hass.locale,
    hass.config,
    hass.states,
    hass.entities,
    formatters
  );

describe("describing zone and geo location triggers", () => {
  it("describes the configured event", () => {
    expect(
      describeRowTrigger({
        trigger: "zone",
        entity_id: "person.anne",
        zone: "zone.home",
        event: "leave",
      })
    ).toBe("When Anne leaves Home zone");
  });

  // Home Assistant defaults the event of both triggers to enter
  it("describes a zone trigger without an event as entering", () => {
    expect(
      describeRowTrigger({
        trigger: "zone",
        entity_id: "person.anne",
        zone: "zone.home",
      })
    ).toBe("When Anne enters Home zone");
  });

  it("describes a geo location trigger without an event as entering", () => {
    expect(
      describeRowTrigger({
        trigger: "geo_location",
        source: "nsw_rural_fire_service_feed",
        zone: "zone.home",
      })
    ).toBe("When nsw_rural_fire_service_feed enters Home zone");
  });
});
