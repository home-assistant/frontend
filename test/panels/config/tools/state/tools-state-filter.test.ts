import { describe, expect, it } from "vitest";

import type { DataTableFiltersValues } from "../../../../../src/data/data_table_filters";
import {
  ATTRIBUTE_FILTER,
  entitySearchText,
  filterStates,
  searchIds,
  type StatesFilterContext,
} from "../../../../../src/panels/config/tools/state/tools-state-filter";
import type { AreaRegistryEntry } from "../../../../../src/data/area/area_registry";
import type { DeviceRegistryEntry } from "../../../../../src/data/device/device_registry";
import type { FloorRegistryEntry } from "../../../../../src/data/floor_registry";
import type { LabelRegistryEntry } from "../../../../../src/data/label/label_registry";
import {
  mockEntity,
  mockStateObj,
} from "../../../../common/entity/context/context-mock";

const states = {
  "light.kitchen_ceiling": mockStateObj({
    entity_id: "light.kitchen_ceiling",
    state: "on",
    attributes: { color_mode: "color_temp", brightness: 180 },
  }),
  "light.lamp": mockStateObj({
    entity_id: "light.lamp",
    state: "off",
    attributes: { color_mode: null },
  }),
  "sensor.temperature": mockStateObj({
    entity_id: "sensor.temperature",
    state: "20.5",
    attributes: { device_class: "temperature", friendly_name: "Hallway" },
  }),
};

const context: StatesFilterContext = {
  registries: {
    entities: {
      // In the kitchen through its device
      "light.kitchen_ceiling": mockEntity({
        entity_id: "light.kitchen_ceiling",
        labels: ["lighting"],
        platform: "hue",
        device_id: "bulb",
      }),
      // In the living room itself
      "light.lamp": mockEntity({
        entity_id: "light.lamp",
        platform: "demo",
        area_id: "living_room",
      }),
    },
    devices: {
      bulb: {
        id: "bulb",
        name: "Ceiling bulb",
        area_id: "kitchen",
      } as DeviceRegistryEntry,
    },
    areas: {
      kitchen: {
        area_id: "kitchen",
        name: "Kitchen",
        floor_id: "ground",
      } as AreaRegistryEntry,
      living_room: {
        area_id: "living_room",
        name: "Living room",
        floor_id: "first",
      } as AreaRegistryEntry,
    },
    floors: {
      ground: {
        floor_id: "ground",
        name: "Ground floor",
      } as FloorRegistryEntry,
      first: { floor_id: "first", name: "First floor" } as FloorRegistryEntry,
    },
  },
  labels: {
    lighting: { label_id: "lighting", name: "Lighting" } as LabelRegistryEntry,
  },
  domainName: (domain) => (domain === "hue" ? "Philips Hue" : domain),
};

const ids = (filters: DataTableFiltersValues) =>
  filterStates(states, filters, context);

describe("filterStates", () => {
  it("keeps everything, sorted by entity ID, without filters", () => {
    expect(ids({})).toEqual([
      "light.kitchen_ceiling",
      "light.lamp",
      "sensor.temperature",
    ]);
  });

  it("matches an attribute name or value, or a name and its value, with wildcards", () => {
    expect(ids({ [ATTRIBUTE_FILTER]: ["BRIGHT*"] })).toEqual([
      "light.kitchen_ceiling",
    ]);
    // As in the original tool, plain text also finds values
    expect(ids({ [ATTRIBUTE_FILTER]: ["hallway"] })).toEqual([
      "sensor.temperature",
    ]);
    expect(ids({ [ATTRIBUTE_FILTER]: ["color_mode:color_temp"] })).toEqual([
      "light.kitchen_ceiling",
    ]);
    expect(ids({ [ATTRIBUTE_FILTER]: ["color_mode:null"] })).toEqual([
      "light.lamp",
    ]);
  });

  it("matches states, domains, device classes, integrations and labels", () => {
    expect(ids({ "ha-filter-entities": ["light.lamp"] })).toEqual([
      "light.lamp",
    ]);
    expect(ids({ "ha-filter-states": ["off"] })).toEqual(["light.lamp"]);
    expect(ids({ "ha-filter-domains": ["sensor"] })).toEqual([
      "sensor.temperature",
    ]);
    expect(ids({ "ha-filter-device-classes": ["temperature"] })).toEqual([
      "sensor.temperature",
    ]);
    expect(ids({ "ha-filter-integrations": ["demo"] })).toEqual(["light.lamp"]);
    expect(ids({ "ha-filter-labels": ["lighting"] })).toEqual([
      "light.kitchen_ceiling",
    ]);
  });

  it("matches areas directly and through the device, and their floors", () => {
    expect(ids({ "ha-filter-floor-areas": { areas: ["kitchen"] } })).toEqual([
      "light.kitchen_ceiling",
    ]);
    expect(ids({ "ha-filter-floor-areas": { floors: ["first"] } })).toEqual([
      "light.lamp",
    ]);
    expect(ids({ "ha-filter-floor-areas": { no_area: true } })).toEqual([
      "sensor.temperature",
    ]);
    // Typed text matches area names, as the original tool's area box did
    expect(ids({ "ha-filter-floor-areas": { patterns: ["LIVING*"] } })).toEqual(
      ["light.lamp"]
    );
  });

  it("matches devices and the entities without one", () => {
    expect(ids({ "ha-filter-devices": ["bulb"] })).toEqual([
      "light.kitchen_ceiling",
    ]);
    expect(ids({ "ha-filter-devices": { ids: [], none: true } })).toEqual([
      "light.lamp",
      "sensor.temperature",
    ]);
  });

  it("matches the entities of a picked device's child devices", () => {
    const withChild: StatesFilterContext = {
      ...context,
      registries: {
        ...context.registries,
        entities: {
          ...context.registries.entities,
          "sensor.temperature": mockEntity({
            entity_id: "sensor.temperature",
            platform: "hue",
            device_id: "bulb_sensor",
          }),
        },
        devices: {
          ...context.registries.devices,
          bulb_sensor: {
            id: "bulb_sensor",
            name: "Bulb sensor",
            parent_device_id: "bulb",
          } as DeviceRegistryEntry,
        },
      },
    };

    expect(
      filterStates(states, { "ha-filter-devices": ["bulb"] }, withChild)
    ).toEqual(["light.kitchen_ceiling", "sensor.temperature"]);
    expect(
      filterStates(states, { "ha-filter-devices": ["bulb_sensor"] }, withChild)
    ).toEqual(["sensor.temperature"]);
    expect(
      filterStates(
        states,
        { "ha-filter-devices": { ids: [], patterns: ["ceiling bulb"] } },
        withChild
      )
    ).toEqual(["light.kitchen_ceiling", "sensor.temperature"]);
  });

  it("matches patterns against ids and names", () => {
    expect(
      ids({ "ha-filter-entities": { ids: [], patterns: ["light.*"] } })
    ).toEqual(["light.kitchen_ceiling", "light.lamp"]);
    expect(
      ids({ "ha-filter-devices": { ids: [], patterns: ["*bulb"] } })
    ).toEqual(["light.kitchen_ceiling"]);
    expect(
      ids({ "ha-filter-integrations": { ids: [], patterns: ["philips*"] } })
    ).toEqual(["light.kitchen_ceiling"]);
  });

  it("matches a device class pattern against its translated name", () => {
    expect(
      filterStates(
        states,
        { "ha-filter-device-classes": { ids: [], patterns: ["tempé*"] } },
        {
          ...context,
          deviceClassName: (stateObj) =>
            stateObj.attributes.device_class === "temperature"
              ? "Température"
              : undefined,
        }
      )
    ).toEqual(["sensor.temperature"]);
  });
});

describe("entity search", () => {
  const text = (entityId: keyof typeof states) =>
    entitySearchText(states[entityId], context);

  it("holds names, places, type, state and attributes", () => {
    const kitchen = text("light.kitchen_ceiling");

    for (const part of [
      "light.kitchen_ceiling",
      "ceiling bulb",
      "kitchen",
      "ground floor",
      "philips hue",
      "lighting",
      "on",
      "color_mode",
      "color_temp",
    ]) {
      expect(kitchen).toContain(part);
    }

    expect(text("sensor.temperature")).toContain("hallway");
  });

  it("needs every term, across any parts, with * as a wildcard", () => {
    const all = Object.keys(states);
    const find = (search: string) =>
      searchIds(all, search, (entityId) =>
        text(entityId as keyof typeof states)
      );

    expect(find("kitchen hue")).toEqual(["light.kitchen_ceiling"]);
    expect(find("first floor off")).toEqual(["light.lamp"]);
    expect(find("sensor.*ture")).toEqual(["sensor.temperature"]);
    // A wildcard stays within one part, like the entity ID
    expect(find("light.*ceiling")).toEqual(["light.kitchen_ceiling"]);
    expect(find("light.*hue")).toEqual([]);
    expect(find("null")).toEqual(["light.lamp"]);
    expect(find("kitchen nothing")).toEqual([]);
    expect(find("  ")).toEqual(all);
  });
});
