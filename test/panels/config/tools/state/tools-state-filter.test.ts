import type { HassEntityState } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";

import {
  filterStatesByColumns,
  type StateColumnFilters,
} from "../../../../../src/panels/config/tools/state/tools-state-filter";
import {
  mockArea,
  mockDevice,
  mockEntity,
  mockStateObj,
} from "../../../../common/entity/context/context-mock";

// The rules people already rely on in the States tool's column filters, so
// they survive the move out of the page.

const states = {
  "light.kitchen_ceiling": mockStateObj({
    entity_id: "light.kitchen_ceiling",
    state: "on",
    attributes: {
      friendly_name: "Ceiling",
      color_mode: "color_temp",
      brightness: 180,
    },
  }),
  "light.lamp": mockStateObj({
    entity_id: "light.lamp",
    state: "off",
    attributes: { friendly_name: "Lamp", color_mode: null },
  }),
  "sensor.temperature": mockStateObj({
    entity_id: "sensor.temperature",
    state: "20.5",
    attributes: { friendly_name: "Temperature" },
  }),
};

const registries = {
  entities: {
    "light.kitchen_ceiling": mockEntity({
      entity_id: "light.kitchen_ceiling",
      device_id: "d1",
    }),
    "light.lamp": mockEntity({ entity_id: "light.lamp", area_id: "living" }),
  },
  devices: {
    d1: mockDevice({ id: "d1", name: "Kitchen light", area_id: "kitchen" }),
  },
  areas: {
    kitchen: mockArea({ area_id: "kitchen", name: "Kitchen" }),
    living: mockArea({ area_id: "living", name: "Living room" }),
  },
};

const formatEntityName = (stateObj: HassEntityState) =>
  String(stateObj.attributes.friendly_name);

const ids = (filters: StateColumnFilters) =>
  filterStatesByColumns(
    states,
    filters,
    formatEntityName,
    registries,
    true
  ).map((entity) => entity.entity_id);

describe("filterStatesByColumns", () => {
  it("matches entity IDs and names with a wildcard, ignoring case", () => {
    expect(ids({ entity: "LIGHT.*" })).toEqual([
      "light.kitchen_ceiling",
      "light.lamp",
    ]);
    expect(ids({ entity: "lamp" })).toEqual(["light.lamp"]);
  });

  it("matches the state", () => {
    expect(ids({ state: "on" })).toEqual(["light.kitchen_ceiling"]);
  });

  it("matches the device name", () => {
    expect(ids({ device: "kitchen*" })).toEqual(["light.kitchen_ceiling"]);
  });

  it("matches the entity's area, or its device's area", () => {
    expect(ids({ area: "kitchen" })).toEqual(["light.kitchen_ceiling"]);
    expect(ids({ area: "living" })).toEqual(["light.lamp"]);
  });

  it("matches an attribute name, or a name and its value", () => {
    expect(ids({ attribute: "brightness" })).toEqual(["light.kitchen_ceiling"]);
    expect(ids({ attribute: "color_mode:color_temp" })).toEqual([
      "light.kitchen_ceiling",
    ]);
    expect(ids({ attribute: "color_mode:null" })).toEqual(["light.lamp"]);
  });

  it("combines filters and sorts by entity ID", () => {
    expect(ids({ entity: "light.*", state: "off" })).toEqual(["light.lamp"]);
    expect(ids({})).toEqual([
      "light.kitchen_ceiling",
      "light.lamp",
      "sensor.temperature",
    ]);
  });
});
