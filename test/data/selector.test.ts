import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import type { DeviceRegistryEntry } from "../../src/data/device/device_registry";
import {
  fillFieldDefaults,
  filterSelectorEntities,
  resolveEntityIDs,
} from "../../src/data/selector";
import type { HomeAssistant } from "../../src/types";

const entity = {
  entity_id: "light.living_room",
  state: "on",
  attributes: {},
} as HassEntityState;

const entityRegistry = {
  "light.living_room": { device_id: "device_1" },
} as unknown as HomeAssistant["entities"];

const devices = {
  device_1: {
    id: "device_1",
    manufacturer: "Signify",
    model: "Hue Bulb",
    model_id: "LCT015",
  } as DeviceRegistryEntry,
} as unknown as HomeAssistant["devices"];

describe("filterSelectorEntities device filter", () => {
  it("matches when the nested device manufacturer matches", () => {
    expect(
      filterSelectorEntities(
        { device: { manufacturer: "Signify" } },
        entity,
        undefined,
        entityRegistry,
        devices
      )
    ).toBe(true);
  });

  it("does not match when the nested device manufacturer differs", () => {
    expect(
      filterSelectorEntities(
        { device: { manufacturer: "Sonos" } },
        entity,
        undefined,
        entityRegistry,
        devices
      )
    ).toBe(false);
  });

  it("matches when model and model_id both match", () => {
    expect(
      filterSelectorEntities(
        { device: { model: "Hue Bulb", model_id: "LCT015" } },
        entity,
        undefined,
        entityRegistry,
        devices
      )
    ).toBe(true);
  });

  it("does not match when one of model or model_id differs", () => {
    expect(
      filterSelectorEntities(
        { device: { model: "Hue Bulb", model_id: "OTHER" } },
        entity,
        undefined,
        entityRegistry,
        devices
      )
    ).toBe(false);
  });

  it("matches the device integration via the lookup", () => {
    expect(
      filterSelectorEntities(
        { device: { integration: "hue" } },
        entity,
        undefined,
        entityRegistry,
        devices,
        { device_1: new Set(["hue"]) }
      )
    ).toBe(true);
  });

  it("does not match a device integration that is absent from the lookup", () => {
    expect(
      filterSelectorEntities(
        { device: { integration: "zha" } },
        entity,
        undefined,
        entityRegistry,
        devices,
        { device_1: new Set(["hue"]) }
      )
    ).toBe(false);
  });

  it("does not match when the entity has no underlying device", () => {
    expect(
      filterSelectorEntities(
        { device: { manufacturer: "Signify" } },
        entity,
        undefined,
        {} as HomeAssistant["entities"],
        devices
      )
    ).toBe(false);
  });

  it("combines device conditions with other entity conditions (AND)", () => {
    expect(
      filterSelectorEntities(
        { domain: "light", device: { manufacturer: "Signify" } },
        entity,
        undefined,
        entityRegistry,
        devices
      )
    ).toBe(true);

    expect(
      filterSelectorEntities(
        { domain: "switch", device: { manufacturer: "Signify" } },
        entity,
        undefined,
        entityRegistry,
        devices
      )
    ).toBe(false);
  });
});

describe("filterSelectorEntities capabilities filter", () => {
  const button = {
    entity_id: "event.button",
    state: "unknown",
    attributes: {
      event_types: ["single_press", "long_press_start", "long_press_end"],
      mode: "auto",
    },
  } as unknown as HassEntityState;

  const matches = (
    capabilities: Record<string, (string | string[])[]>,
    stateObj: HassEntityState = button
  ) => filterSelectorEntities({ capabilities }, stateObj);

  it("matches when the entity has one of the listed values", () => {
    expect(matches({ event_types: ["multi_press", "single_press"] })).toBe(
      true
    );
    expect(matches({ event_types: ["multi_press", "press_start"] })).toBe(
      false
    );
  });

  it("requires every value of a nested list", () => {
    expect(
      matches({ event_types: [["long_press_start", "long_press_end"]] })
    ).toBe(true);
    expect(matches({ event_types: [["long_press_start", "press_end"]] })).toBe(
      false
    );
  });

  it("matches a nested list as one of the alternatives", () => {
    expect(
      matches({ event_types: ["multi_press", ["single_press", "press_end"]] })
    ).toBe(false);
    expect(
      matches({
        event_types: ["multi_press", ["long_press_start", "long_press_end"]],
      })
    ).toBe(true);
  });

  it("matches a scalar attribute against the listed values", () => {
    expect(matches({ mode: ["auto", "manual"] })).toBe(true);
    expect(matches({ mode: ["manual"] })).toBe(false);
  });

  it("requires every capability to match", () => {
    expect(matches({ event_types: ["single_press"], mode: ["auto"] })).toBe(
      true
    );
    expect(matches({ event_types: ["single_press"], mode: ["manual"] })).toBe(
      false
    );
  });

  it("does not match when the attribute is missing or null", () => {
    expect(matches({ hvac_modes: ["heat"] })).toBe(false);
    expect(
      matches({ event_types: ["single_press"] }, {
        ...button,
        attributes: { event_types: null },
      } as unknown as HassEntityState)
    ).toBe(false);
  });
});

describe("resolveEntityIDs", () => {
  const areaHass = {
    states: {
      "light.kitchen": { entity_id: "light.kitchen", state: "on" },
      "sensor.kitchen_hub_temp": {
        entity_id: "sensor.kitchen_hub_temp",
        state: "20",
      },
      "sensor.hallway_probe": { entity_id: "sensor.hallway_probe", state: "5" },
    },
    entities: {
      "light.kitchen": { entity_id: "light.kitchen", device_id: "hub" },
      "sensor.kitchen_hub_temp": {
        entity_id: "sensor.kitchen_hub_temp",
        device_id: "hub",
      },
      "sensor.hallway_probe": {
        entity_id: "sensor.hallway_probe",
        device_id: "hub",
        area_id: "hallway",
      },
    },
    devices: { hub: { id: "hub", area_id: "kitchen" } },
    areas: { kitchen: { area_id: "kitchen" }, hallway: { area_id: "hallway" } },
  } as unknown as HomeAssistant;

  const resolve = (target) =>
    resolveEntityIDs(
      areaHass.states,
      target,
      areaHass.entities,
      areaHass.devices,
      areaHass.areas
    ).sort();

  it("skips entities of an area device that are assigned to another area", () => {
    expect(resolve({ area_id: "kitchen" })).toEqual([
      "light.kitchen",
      "sensor.kitchen_hub_temp",
    ]);
  });

  it("keeps every entity of a directly targeted device", () => {
    expect(resolve({ device_id: "hub" })).toEqual([
      "light.kitchen",
      "sensor.hallway_probe",
      "sensor.kitchen_hub_temp",
    ]);
  });

  it("keeps the entity when its own area is targeted as well", () => {
    expect(resolve({ area_id: ["kitchen", "hallway"] })).toEqual([
      "light.kitchen",
      "sensor.hallway_probe",
      "sensor.kitchen_hub_temp",
    ]);
  });

  // Excludes are global: resolved like a target and taken out of everything
  // the target includes, so logbook, history and state selectors only show
  // what the action or trigger actually acts on.
  describe("exclude", () => {
    it("takes an excluded entity out of an area", () => {
      expect(
        resolve({
          area_id: "kitchen",
          exclude: { entity_id: "light.kitchen" },
        })
      ).toEqual(["sensor.kitchen_hub_temp"]);
    });

    it("takes an excluded area out of a device", () => {
      expect(
        resolve({ device_id: "hub", exclude: { area_id: "hallway" } })
      ).toEqual(["light.kitchen", "sensor.kitchen_hub_temp"]);
    });

    it("takes an excluded device out of every included target", () => {
      expect(
        resolve({
          area_id: ["kitchen", "hallway"],
          exclude: { device_id: ["hub"] },
        })
      ).toEqual([]);
    });

    it("wins over an explicit include of the same entity", () => {
      expect(
        resolve({
          entity_id: ["light.kitchen", "sensor.hallway_probe"],
          exclude: { entity_id: "light.kitchen" },
        })
      ).toEqual(["sensor.hallway_probe"]);
    });

    it("leaves the target alone when the exclude matches nothing", () => {
      expect(
        resolve({ area_id: "kitchen", exclude: { area_id: "deleted_area" } })
      ).toEqual(["light.kitchen", "sensor.kitchen_hub_temp"]);
    });

    it("resolves nothing for an exclude on its own", () => {
      expect(resolve({ exclude: { area_id: "kitchen" } })).toEqual([]);
    });
  });
});

describe("fillFieldDefaults", () => {
  const fields: Parameters<typeof fillFieldDefaults>[1] = [
    ["flash", { required: true, selector: { boolean: {} } }],
    ["transition", { default: 2, selector: { number: {} } }],
    ["effect", { default: "none" }],
  ];

  it("only sets required booleans unless defaults are loaded", () => {
    expect(fillFieldDefaults({}, fields, false)).toEqual({
      values: { flash: false },
      changed: true,
    });
  });

  it("loads defaults for fields with a selector, without touching set ones", () => {
    const values = { transition: 5 };
    expect(fillFieldDefaults(values, fields, true)).toEqual({
      values: { flash: false, transition: 5 },
      changed: true,
    });
    expect(values).toEqual({ transition: 5 });
  });
});
