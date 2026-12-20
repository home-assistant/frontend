import { describe, expect, it } from "vitest";
import type { HassServices } from "home-assistant-js-websocket";
import { portAction, portTrigger } from "../../src/data/automation_replace";
import type { TriggerDescriptions } from "../../src/data/trigger";
import type { HomeAssistant } from "../../src/types";
import { createMockEntityState } from "../fixtures/hass";

// Frozen inputs make any mutation of the old or new item throw.
const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

const lightTarget = { entity: [{ domain: "light" }] };

const services = {
  light: {
    turn_on: {
      target: lightTarget,
      fields: {
        transition: {
          selector: {
            number: { min: 0, max: 300, unit_of_measurement: "seconds" },
          },
        },
        brightness_pct: {
          selector: { number: { min: 0, max: 100, unit_of_measurement: "%" } },
        },
        flash: { selector: { select: { options: ["short", "long"] } } },
        effect: { selector: { text: null } },
      },
    },
    turn_off: {
      target: lightTarget,
      fields: {
        // A section only groups fields, its values stay at the top level.
        advanced_fields: {
          collapsed: true,
          fields: {
            transition: {
              selector: {
                number: { min: 0, max: 300, unit_of_measurement: "seconds" },
              },
            },
          },
        },
      },
    },
    toggle: {
      target: lightTarget,
      fields: {
        transition: {
          selector: {
            number: { min: 0, max: 300, unit_of_measurement: "seconds" },
          },
        },
        brightness_pct: {
          selector: { number: { min: 0, max: 40, unit_of_measurement: "%" } },
        },
        flash: { selector: { select: { options: ["short"] } } },
        effect: { selector: { select: { options: ["rainbow"] } } },
      },
    },
  },
  homeassistant: {
    turn_on: { target: {}, fields: {} },
  },
  media: {
    wait: {
      fields: { duration: { selector: { duration: {} } } },
    },
    play: {
      fields: {
        until_end: {
          required: true,
          default: true,
          selector: { boolean: {} },
        },
        duration: {
          default: { seconds: 10 },
          selector: { duration: {} },
          visible: { field: "until_end", value: false },
        },
        loop: {
          required: true,
          selector: { boolean: {} },
          visible: { field: "until_end", value: false },
        },
      },
    },
  },
  switch: {
    turn_on: { target: { entity: [{ domain: "switch" }] }, fields: {} },
  },
  script: {
    first: { fields: {}, response: { optional: true } },
    second: { fields: {}, response: { optional: true } },
  },
} as unknown as HassServices;

const states = {
  "light.kitchen": createMockEntityState("light.kitchen", "on"),
  "light.garage": createMockEntityState("light.garage", "on"),
  "switch.kettle": createMockEntityState("switch.kettle", "off"),
};
const entities = {
  "light.kitchen": { entity_id: "light.kitchen", area_id: "kitchen" },
  "light.garage": { entity_id: "light.garage", area_id: "garage" },
  "switch.kettle": { entity_id: "switch.kettle", area_id: "kitchen" },
} as unknown as HomeAssistant["entities"];
const devices: HomeAssistant["devices"] = {};
const areas: HomeAssistant["areas"] = {};

describe("portAction", () => {
  it("keeps the target and fitting data when swapping between services", () => {
    const result = portAction(
      deepFreeze({
        action: "light.turn_on",
        alias: "Turn on the kitchen light",
        note: "Only in the evening",
        enabled: false,
        continue_on_error: true,
        metadata: {},
        target: { entity_id: "light.kitchen" },
        data: { transition: 5, brightness_pct: 50 },
      }),
      deepFreeze({ action: "light.turn_off", metadata: {} }),
      states,
      entities,
      devices,
      areas,
      services
    );

    expect(result).toEqual({
      action: "light.turn_off",
      metadata: {},
      note: "Only in the evening",
      enabled: false,
      continue_on_error: true,
      target: { entity_id: "light.kitchen" },
      data: { transition: 5 },
    });
  });

  it("only keeps values from identical fields", () => {
    const result = portAction(
      {
        action: "light.turn_on",
        data: {
          transition: "{{ transition }}",
          brightness_pct: 50,
          flash: "short",
          effect: "{{ effect }}",
        },
      },
      { action: "light.toggle", metadata: {} },
      states,
      entities,
      devices,
      areas,
      services
    );

    expect(result).toMatchObject({
      data: { transition: "{{ transition }}" },
    });
    expect(Object.keys((result as { data: object }).data)).toEqual([
      "transition",
    ]);
  });

  it("reads targets stored in data", () => {
    const result = portAction(
      {
        action: "light.turn_on",
        data: { floor_id: "ground_floor", label_id: "evening" },
      },
      { action: "light.turn_off", metadata: {} },
      states,
      entities,
      devices,
      areas,
      services
    );

    expect(result).toMatchObject({
      target: { floor_id: "ground_floor", label_id: "evening" },
    });
  });

  it("splits comma separated entity ids and keeps the exclusions", () => {
    const result = portAction(
      {
        action: "homeassistant.turn_on",
        target: {
          entity_id: "light.kitchen, Light.Garage, switch.kettle",
          exclude: { entity_id: "light.nightlight" },
        },
      },
      { action: "light.turn_off", metadata: {} },
      states,
      entities,
      devices,
      areas,
      services
    );

    expect(result).toMatchObject({
      target: {
        entity_id: ["light.kitchen", "light.garage"],
        exclude: { entity_id: "light.nightlight" },
      },
    });
  });

  it("only keeps targets that match a different target selector", () => {
    const result = portAction(
      {
        action: "light.turn_on",
        target: {
          entity_id: ["light.kitchen", "switch.kettle"],
          area_id: ["kitchen", "garage"],
        },
        data: { transition: 5 },
      },
      { action: "switch.turn_on", metadata: {} },
      states,
      entities,
      devices,
      areas,
      services
    );

    expect(result).toEqual({
      action: "switch.turn_on",
      metadata: {},
      target: { entity_id: ["switch.kettle"], area_id: ["kitchen"] },
      data: {},
    });
  });

  it("keeps a response variable only if the new service responds", () => {
    const old = { action: "script.first", response_variable: "result" };

    expect(
      portAction(
        old,
        { action: "script.second", metadata: {} },
        states,
        entities,
        devices,
        areas,
        services
      )
    ).toMatchObject({ response_variable: "result" });
    expect(
      portAction(
        old,
        { action: "light.turn_off", metadata: {} },
        states,
        entities,
        devices,
        areas,
        services
      )
    ).not.toHaveProperty("response_variable");
  });

  it("leaves out the defaults and values of hidden fields", () => {
    const result = portAction(
      { action: "media.wait", data: { duration: { seconds: 30 } } },
      { action: "media.play", metadata: {} },
      states,
      entities,
      devices,
      areas,
      services
    );

    expect(result).toEqual({
      action: "media.play",
      metadata: {},
      data: { until_end: true },
    });
  });

  it("doesn't carry continue_on_error onto a condition", () => {
    const result = portAction(
      { action: "light.turn_on", continue_on_error: true, enabled: false },
      { condition: "state", entity_id: "", state: "" },
      states,
      entities,
      devices,
      areas,
      services
    );

    expect(result).toEqual({
      condition: "state",
      entity_id: "",
      state: "",
      enabled: false,
    });
  });
});

const behavior = {
  required: true,
  default: "each",
  selector: { automation_behavior: { mode: "trigger" } },
};

const triggerDescriptions = {
  "light.turned_on": {
    target: { entity: { domain: "light" } },
    fields: { behavior, for: { selector: { duration: {} } } },
  },
  "light.turned_off": {
    target: { entity: { domain: "light" } },
    fields: {
      behavior,
      for: { selector: { duration: {} } },
      ignore_unavailable: { required: true, selector: { boolean: {} } },
    },
  },
  "media.waited": {
    fields: { duration: { selector: { duration: {} } } },
  },
  "media.played": {
    fields: {
      until_end: {
        required: true,
        default: true,
        selector: { boolean: {} },
      },
      duration: {
        default: { seconds: 10 },
        selector: { duration: {} },
        visible: { field: "until_end", value: false },
      },
      loop: {
        required: true,
        selector: { boolean: {} },
        visible: { field: "until_end", value: false },
      },
    },
  },
} as TriggerDescriptions;

describe("portTrigger", () => {
  it("keeps the target and options and fills the defaults", () => {
    const result = portTrigger(
      deepFreeze({
        trigger: "light.turned_on",
        id: "lights",
        alias: "Light turned on",
        target: { entity_id: "light.kitchen" },
        options: { behavior: "first", for: { minutes: 1 } },
      }),
      deepFreeze({ trigger: "light.turned_off" }),
      states,
      entities,
      devices,
      areas,
      triggerDescriptions
    );

    expect(result).toEqual({
      trigger: "light.turned_off",
      id: "lights",
      target: { entity_id: "light.kitchen" },
      options: {
        behavior: "first",
        for: { minutes: 1 },
        ignore_unavailable: false,
      },
    });
  });

  it("leaves out the defaults and values of hidden fields", () => {
    const result = portTrigger(
      { trigger: "media.waited", options: { duration: { seconds: 30 } } },
      { trigger: "media.played" },
      states,
      entities,
      devices,
      areas,
      triggerDescriptions
    );

    expect(result).toEqual({
      trigger: "media.played",
      options: { until_end: true },
    });
  });

  it("reads options stored at the top level", () => {
    const result = portTrigger(
      { trigger: "light.turned_on", for: { minutes: 2 } } as never,
      { trigger: "light.turned_off" },
      states,
      entities,
      devices,
      areas,
      triggerDescriptions
    );

    expect(result).toMatchObject({ options: { for: { minutes: 2 } } });
  });

  it("only keeps the row settings of built-in triggers", () => {
    const result = portTrigger(
      {
        trigger: "state",
        id: "door",
        alias: "Door opened",
        note: "Front door",
        enabled: false,
        variables: { room: "hall" },
        entity_id: ["light.kitchen"],
        to: "on",
      },
      { trigger: "light.turned_off" },
      states,
      entities,
      devices,
      areas,
      triggerDescriptions
    );

    // Without a target, the behavior default is left for the editor.
    expect(result).toEqual({
      trigger: "light.turned_off",
      id: "door",
      note: "Front door",
      enabled: false,
      variables: { room: "hall" },
      options: { ignore_unavailable: false },
    });
  });
});
