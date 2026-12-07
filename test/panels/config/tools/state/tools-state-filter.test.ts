import { describe, expect, it } from "vitest";

import type {
  DataTableFiltersItems,
  DataTableFiltersValues,
} from "../../../../../src/data/data_table_filters";
import {
  ATTRIBUTE_FILTER,
  filterStates,
} from "../../../../../src/panels/config/tools/state/tools-state-filter";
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
    attributes: { device_class: "temperature" },
  }),
};

const entities = {
  "light.kitchen_ceiling": mockEntity({
    entity_id: "light.kitchen_ceiling",
    labels: ["lighting"],
    platform: "hue",
  }),
  "light.lamp": mockEntity({ entity_id: "light.lamp", platform: "demo" }),
};

const ids = (
  filters: DataTableFiltersValues,
  items: DataTableFiltersItems = {}
) => filterStates(states, filters, items, entities);

describe("filterStates", () => {
  it("keeps everything, sorted by entity ID, without filters", () => {
    expect(ids({})).toEqual([
      "light.kitchen_ceiling",
      "light.lamp",
      "sensor.temperature",
    ]);
  });

  it("matches an attribute name, or a name and its value, with wildcards", () => {
    expect(ids({ [ATTRIBUTE_FILTER]: ["BRIGHT*"] })).toEqual([
      "light.kitchen_ceiling",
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

  it("keeps only the entities every filter's items hold", () => {
    expect(
      ids(
        { "ha-filter-domains": ["light"] },
        {
          "ha-filter-devices": new Set(["light.lamp", "sensor.temperature"]),
        }
      )
    ).toEqual(["light.lamp"]);
  });
});
