import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";
import type {
  Condition,
  Trigger,
  TriggerCondition,
} from "../../src/data/automation";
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
import type { DelayAction } from "../../src/data/script";
import { describeAction } from "../../src/data/script_i18n";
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
    "light.kitchen": {
      entity_id: "light.kitchen",
      state: "on",
      attributes: { friendly_name: "Kitchen light" },
    },
    "sensor.temperature": {
      entity_id: "sensor.temperature",
      state: "21",
      attributes: { friendly_name: "Temperature" },
    },
  },
  entities: {},
} as unknown as HomeAssistant;

const formatters = {
  formatEntityState: (_stateObj, state?: string) => state ?? "",
} as HomeAssistantFormatters;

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

const describeRowCondition = (condition: Condition) =>
  describeCondition(
    condition,
    [],
    hass.localize,
    hass.locale,
    hass.config,
    hass.states,
    hass.entities,
    formatters
  );

describe("describing state triggers and conditions", () => {
  const trigger: Trigger = {
    trigger: "state",
    entity_id: "light.kitchen",
    to: "on",
  };
  const condition: Condition = {
    condition: "state",
    entity_id: "light.kitchen",
    state: "on",
  };

  it("leaves the entities out, they are rendered as targets", () => {
    expect(describeRowTrigger(trigger)).toBe("State changed to on");
    expect(describeRowCondition(condition)).toBe("State is on");
  });

  it("describes negated from and to states", () => {
    expect(
      describeRowTrigger({
        trigger: "state",
        entity_id: "light.kitchen",
        not_from: ["unavailable", "unknown"],
      })
    ).toBe("State changed from any state except unavailable and unknown");
    expect(
      describeRowTrigger({
        trigger: "state",
        entity_id: "light.kitchen",
        from: "off",
        not_to: "on",
      })
    ).toBe("State changed from off to any state except on");
  });

  it("falls back to the label when nothing is configured yet", () => {
    expect(
      describeRowTrigger({ trigger: "state", entity_id: "light.kitchen" })
    ).toBe("State or any attribute changed");
    expect(
      describeRowCondition({
        condition: "state",
        entity_id: "light.kitchen",
        state: [],
      })
    ).toBe("State");
  });
});

describe("describing numeric state triggers and conditions", () => {
  const trigger: Trigger = {
    trigger: "numeric_state",
    entity_id: "sensor.temperature",
    above: 20,
  };
  const condition: Condition = {
    condition: "numeric_state",
    entity_id: "sensor.temperature",
    above: 20,
  };

  it("leaves the entities out, they are rendered as targets", () => {
    expect(describeRowTrigger(trigger)).toBe("Numeric state crossed above 20");
    expect(describeRowCondition(condition)).toBe("Numeric state is above 20");
  });

  it("describes both thresholds", () => {
    expect(describeRowTrigger({ ...trigger, below: 30 })).toBe(
      "Numeric state crossed above 20 and below 30"
    );
    expect(describeRowCondition({ ...condition, below: 30 })).toBe(
      "Numeric state is above 20 and below 30"
    );
  });

  it("leaves out a trigger duration of zero", () => {
    expect(describeRowTrigger({ ...trigger, for: { minutes: 5 } })).toBe(
      "Numeric state crossed above 20 for 5:00"
    );
    // The duration selector stores a cleared duration as zeros
    expect(
      describeRowTrigger({
        ...trigger,
        for: { hours: 0, minutes: 0, seconds: 0 },
      })
    ).toBe("Numeric state crossed above 20");
  });

  it("falls back to the label without a threshold", () => {
    expect(
      describeRowTrigger({
        trigger: "numeric_state",
        entity_id: "sensor.temperature",
      })
    ).toBe("Numeric state crossed threshold");
    expect(
      describeRowCondition({
        condition: "numeric_state",
        entity_id: "sensor.temperature",
      })
    ).toBe("Numeric state");
  });
});

describe("standalone trigger-condition descriptions", () => {
  it("leaves the IDs out and preserves aliases", () => {
    const condition: TriggerCondition = {
      condition: "trigger",
      id: ["motion", "timer"],
    };
    expect(
      describeCondition(
        condition,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        formatters
      )
    ).toBe("If triggered by");
    expect(
      describeAction(
        condition,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        hass.services,
        formatters
      )
    ).toBe("Test: If triggered by");
    const aliased = { ...condition, alias: "Custom label" };
    expect(
      describeCondition(
        aliased,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        formatters
      )
    ).toBe("Custom label");
    expect(
      describeAction(
        aliased,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        hass.services,
        formatters
      )
    ).toBe("Custom label");
    expect(
      describeAction(
        aliased,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        hass.services,
        formatters,
        undefined,
        { ignoreAlias: true }
      )
    ).toBe("Test: If triggered by");
  });
});

describe("describing durations given as text", () => {
  // Home Assistant reads two parts as hours and minutes, so "0:05" is 5 minutes
  it.each([
    ["0:05", "5:00"],
    ["00:00:30", "30 seconds"],
    // Text that is not a duration is shown as it is
    ["oops", "oops"],
    ["01:bad:00", "01:bad:00"],
  ])("describes %s as %s", (text, duration) => {
    expect(
      describeRowTrigger({
        trigger: "state",
        entity_id: "light.kitchen",
        to: "on",
        for: text,
      })
    ).toBe(`State changed to on for ${duration}`);
    expect(
      describeAction(
        { delay: text },
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        hass.services,
        formatters
      )
    ).toBe(`Delay for ${duration}`);
  });

  it("describes a zero delay given as text as it is", () => {
    expect(
      describeAction(
        { delay: "00:00:00" },
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        hass.services,
        formatters
      )
    ).toBe("Delay for 00:00:00");
  });
});

describe("describing durations given in seconds", () => {
  it.each([
    [30, "30 seconds"],
    [90, "1:30"],
  ])("describes %i seconds as %s", (seconds, duration) => {
    expect(
      describeRowTrigger({
        trigger: "state",
        entity_id: "light.kitchen",
        to: "on",
        for: seconds,
      })
    ).toBe(`State changed to on for ${duration}`);
    expect(
      describeAction(
        { delay: seconds },
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        hass.services,
        formatters
      )
    ).toBe(`Delay for ${duration}`);
  });

  // Home Assistant also takes a number of seconds for a time offset
  it("keeps the sign of a negative number of seconds", () => {
    expect(
      describeRowTrigger({
        trigger: "time",
        at: { entity_id: "sensor.alarm", offset: -300 },
      } as unknown as Trigger)
    ).toContain("offset by -5:00");
  });
});

describe("describing delays", () => {
  // Home Assistant also takes a template for each unit of a delay
  it.each([
    [{ minutes: "{{ states('input_number.delay') | int }}" }],
    [{ hours: 1, minutes: "{{ states('input_number.delay') | int }}" }],
  ])("describes a delay of %o as based on a template", (delay) => {
    expect(
      describeAction(
        { delay } as unknown as DelayAction,
        [],
        hass.localize,
        hass.locale,
        hass.config,
        hass.states,
        hass.entities,
        hass.services,
        formatters
      )
    ).toBe("Delay based on a template");
  });
});
