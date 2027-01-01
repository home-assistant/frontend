import type { HassService } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import {
  applyServiceFieldVisibility,
  fillServiceFieldDefaults,
  getServiceCallEntityIds,
  getServiceFlatFields,
} from "../../src/data/service";

describe("getServiceCallEntityIds", () => {
  it("returns an empty list when no entities are targeted", () => {
    expect(getServiceCallEntityIds()).toEqual([]);
    expect(getServiceCallEntityIds({ brightness: 50 }, {})).toEqual([]);
    expect(getServiceCallEntityIds({}, { area_id: "kitchen" })).toEqual([]);
  });

  it("reads a single entity from target or service data", () => {
    expect(getServiceCallEntityIds({}, { entity_id: "light.a" })).toEqual([
      "light.a",
    ]);
    expect(getServiceCallEntityIds({ entity_id: "light.a" })).toEqual([
      "light.a",
    ]);
  });

  it("prefers the target over the legacy service data entity ids", () => {
    expect(
      getServiceCallEntityIds(
        { entity_id: ["light.a", "light.b"] },
        { entity_id: ["light.b", "light.c"] }
      )
    ).toEqual(["light.b", "light.c"]);
  });

  it("deduplicates entity ids", () => {
    expect(
      getServiceCallEntityIds({}, { entity_id: ["light.a", "light.a"] })
    ).toEqual(["light.a"]);
  });

  it("splits comma separated ids and lowercases them like Core does", () => {
    expect(
      getServiceCallEntityIds({}, { entity_id: "Light.A, light.b ,light.a" })
    ).toEqual(["light.a", "light.b"]);
  });

  it("ignores wildcard, malformed, and non-string entity ids", () => {
    expect(getServiceCallEntityIds({ entity_id: "all" })).toEqual([]);
    expect(
      getServiceCallEntityIds(
        {},
        { entity_id: ["all", "none", "", "light", 5] as unknown as string[] }
      )
    ).toEqual([]);
  });
});

const asFields = (fields: Record<string, unknown>) =>
  fields as unknown as HassService["fields"];

describe("getServiceFlatFields", () => {
  it("keeps a top level field as it is", () => {
    const fields = {
      a: { selector: { boolean: {} } },
      b: { selector: { text: {} }, visible: { field: "a", value: true } },
    };
    expect(getServiceFlatFields(asFields(fields))).toEqual(
      Object.entries(fields)
    );
  });

  it("gives the fields of a section the condition of the section", () => {
    expect(
      getServiceFlatFields(
        asFields({
          a: { selector: { boolean: {} } },
          section: {
            visible: { field: "a", value: true },
            fields: {
              b: { selector: { text: {} } },
              c: {
                selector: { text: {} },
                visible: { field: "b", operator: "exists" },
              },
            },
          },
        })
      )
    ).toEqual([
      ["a", { selector: { boolean: {} } }],
      ["b", { selector: { text: {} }, visible: [{ field: "a", value: true }] }],
      [
        "c",
        {
          selector: { text: {} },
          visible: [
            { field: "a", value: true },
            { field: "b", operator: "exists" },
          ],
        },
      ],
    ]);
  });

  it("hides every field of a section that is never visible", () => {
    expect(
      getServiceFlatFields(
        asFields({
          section: {
            visible: false,
            fields: { a: { selector: { text: {} } } },
          },
        })
      )
    ).toEqual([["a", { selector: { text: {} }, visible: false }]]);
  });
});

const sectionFields = asFields({
  until_end: {
    required: true,
    default: true,
    selector: { boolean: {} },
  },
  advanced: {
    visible: { field: "until_end", value: false },
    fields: {
      duration: {
        default: { seconds: 10 },
        selector: { duration: {} },
      },
      loop: { required: true, selector: { boolean: {} } },
    },
  },
});

describe("fillServiceFieldDefaults", () => {
  it("adds no defaults to the fields of a hidden section", () => {
    expect(fillServiceFieldDefaults(sectionFields, {}, true)).toEqual({
      values: { until_end: true },
      changed: true,
    });
  });
});

describe("applyServiceFieldVisibility", () => {
  it("removes the values of the fields of a section that gets hidden", () => {
    expect(
      applyServiceFieldVisibility(
        sectionFields,
        { until_end: false, duration: { seconds: 5 }, loop: true },
        { until_end: true, duration: { seconds: 5 }, loop: true }
      )
    ).toEqual({
      data: { until_end: true },
      hidden: new Set(["duration", "loop"]),
    });
  });
});
