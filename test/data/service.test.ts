import type { HassService } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import {
  applyServiceFieldVisibility,
  fillServiceFieldDefaults,
  getServiceCallEntityIds,
  getServiceFieldDefaults,
  getServiceFieldVisibility,
  getServiceHiddenFields,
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

describe("getServiceFieldVisibility", () => {
  it("keeps the condition of a top level field", () => {
    expect(
      getServiceFieldVisibility(
        asFields({
          a: { selector: { boolean: {} } },
          b: { selector: { text: {} }, visible: { field: "a", value: true } },
        })
      )
    ).toEqual([
      ["a", undefined],
      ["b", { field: "a", value: true }],
    ]);
  });

  it("flattens the fields of a section", () => {
    expect(
      getServiceFieldVisibility(
        asFields({
          section: {
            fields: {
              a: { selector: { boolean: {} } },
              b: { selector: { text: {} } },
            },
          },
        })
      )
    ).toEqual([
      ["a", []],
      ["b", []],
    ]);
  });

  it("gives the fields of a section the condition of the section", () => {
    expect(
      getServiceFieldVisibility(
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
      ["a", undefined],
      ["b", [{ field: "a", value: true }]],
      [
        "c",
        [
          { field: "a", value: true },
          { field: "b", operator: "exists" },
        ],
      ],
    ]);
  });

  it("hides every field of a section that is never visible", () => {
    expect(
      getServiceFieldVisibility(
        asFields({
          section: {
            visible: false,
            fields: { a: { selector: { text: {} } } },
          },
        })
      )
    ).toEqual([["a", false]]);
  });
});

describe("getServiceHiddenFields", () => {
  const modeFields = {
    mode: {
      required: true,
      default: "clip",
      selector: { select: { options: ["clip", "snapshot"] } },
    },
    advanced: {
      fields: {
        duration: {
          required: true,
          selector: { duration: {} },
          visible: { field: "mode", value: "clip" },
        },
      },
    },
  } as unknown as HassService["fields"];
  const visibility = getServiceFieldVisibility(modeFields);
  const defaults = getServiceFieldDefaults(modeFields);

  it("collects the defaults of fields, including fields in sections", () => {
    expect(defaults).toEqual({ mode: "clip" });
  });

  it("evaluates a field without a value with its default", () => {
    expect(getServiceHiddenFields(visibility, defaults, {})).toEqual(new Set());
    expect(
      getServiceHiddenFields(visibility, defaults, { mode: undefined })
    ).toEqual(new Set());
  });

  it("never hides a field based on a template", () => {
    expect(
      getServiceHiddenFields(visibility, defaults, {
        mode: "{{ states('input_select.mode') }}",
      })
    ).toEqual(new Set());
  });

  it("keeps the conditions that do not depend on a template", () => {
    const fields = {
      enabled: { selector: { boolean: {} } },
      mode: { selector: { text: {} } },
      section: {
        visible: { field: "enabled", value: true },
        fields: {
          duration: {
            selector: { duration: {} },
            visible: { field: "mode", value: "clip" },
          },
        },
      },
    } as unknown as HassService["fields"];
    expect(
      getServiceHiddenFields(
        getServiceFieldVisibility(fields),
        {},
        {
          enabled: false,
          mode: "{{ states('input_select.mode') }}",
        }
      )
    ).toEqual(new Set(["duration"]));
  });

  it("uses the value of the field when it has one", () => {
    expect(
      getServiceHiddenFields(visibility, defaults, { mode: "snapshot" })
    ).toEqual(new Set(["duration"]));
  });
});

const playbackFields = {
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
} as unknown as HassService["fields"];

describe("fillServiceFieldDefaults", () => {
  it("adds no defaults to hidden fields", () => {
    expect(fillServiceFieldDefaults(playbackFields, {}, true)).toEqual({
      values: { until_end: true },
      changed: true,
    });
  });

  it("keeps the values of hidden fields that are already set", () => {
    const data = { until_end: true, duration: { seconds: 5 } };
    expect(fillServiceFieldDefaults(playbackFields, data, false)).toEqual({
      values: data,
      changed: false,
    });
  });
});

describe("applyServiceFieldVisibility", () => {
  it("removes the values of fields that get hidden", () => {
    expect(
      applyServiceFieldVisibility(
        playbackFields,
        { until_end: false, duration: { seconds: 5 }, loop: true },
        { until_end: true, duration: { seconds: 5 }, loop: true }
      )
    ).toEqual({
      data: { until_end: true },
      hidden: new Set(["duration", "loop"]),
    });
  });

  it("gives fields that show again their default", () => {
    expect(
      applyServiceFieldVisibility(
        playbackFields,
        { until_end: true },
        { until_end: false }
      )
    ).toEqual({
      data: { until_end: false, duration: { seconds: 10 }, loop: false },
      hidden: new Set(),
    });
  });

  it("keeps the value of a field that stays visible", () => {
    const fields = {
      a: { selector: { boolean: {} } },
      m: {
        required: true,
        selector: { boolean: {} },
        visible: { field: "a", value: true },
      },
      x: {
        selector: { number: {} },
        visible: {
          condition: "or",
          conditions: [
            { field: "a", value: false },
            { field: "m", value: false },
          ],
        },
      },
    } as unknown as HassService["fields"];
    expect(
      applyServiceFieldVisibility(fields, { a: false, x: 5 }, { a: true, x: 5 })
    ).toEqual({ data: { a: true, m: false, x: 5 }, hidden: new Set() });
  });

  it("gives defaults to fields shown by a restored default", () => {
    const fields = {
      enabled: { selector: { boolean: {} } },
      mode: {
        required: true,
        default: "clip",
        selector: { select: { options: ["clip", "snapshot"] } },
        visible: { field: "enabled", value: true },
      },
      duration: {
        required: true,
        default: 5,
        selector: { number: {} },
        visible: { field: "mode", value: "clip" },
      },
    } as unknown as HassService["fields"];
    expect(
      applyServiceFieldVisibility(fields, { enabled: false }, { enabled: true })
    ).toEqual({
      data: { enabled: true, mode: "clip", duration: 5 },
      hidden: new Set(),
    });
  });
});
