import { describe, expect, it } from "vitest";
import {
  applyFieldVisibility,
  fillVisibleFieldDefaults,
  getHiddenFieldKeys,
  type FieldWithVisibility,
} from "../../src/data/field_visibility";

const asEntries = (
  fields: Record<string, FieldWithVisibility>
): [string, FieldWithVisibility][] => Object.entries(fields);

describe("getHiddenFieldKeys", () => {
  const modeFields = asEntries({
    mode: {
      required: true,
      default: "clip",
      selector: { select: { options: ["clip", "snapshot"] } },
    },
    duration: {
      required: true,
      selector: { duration: {} },
      visible: { field: "mode", value: "clip" },
    },
  });

  it("evaluates a field without a value with its default", () => {
    expect(getHiddenFieldKeys(modeFields, {})).toEqual(new Set());
    expect(getHiddenFieldKeys(modeFields, { mode: undefined })).toEqual(
      new Set()
    );
  });

  it("never hides a field based on a template", () => {
    expect(
      getHiddenFieldKeys(modeFields, {
        mode: "{{ states('input_select.mode') }}",
      })
    ).toEqual(new Set());
  });

  it("keeps the conditions that do not depend on a template", () => {
    const fields = asEntries({
      enabled: { selector: { boolean: {} } },
      mode: { selector: { text: {} } },
      duration: {
        selector: { duration: {} },
        visible: [
          { field: "enabled", value: true },
          { field: "mode", value: "clip" },
        ],
      },
    });
    expect(
      getHiddenFieldKeys(fields, {
        enabled: false,
        mode: "{{ states('input_select.mode') }}",
      })
    ).toEqual(new Set(["duration"]));
  });

  it("uses the value of the field when it has one", () => {
    expect(getHiddenFieldKeys(modeFields, { mode: "snapshot" })).toEqual(
      new Set(["duration"])
    );
  });
});

const playbackFields = asEntries({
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
});

describe("fillVisibleFieldDefaults", () => {
  it("adds no defaults to hidden fields", () => {
    expect(fillVisibleFieldDefaults(playbackFields, {}, true)).toEqual({
      values: { until_end: true },
      changed: true,
    });
  });

  it("keeps the values of hidden fields that are already set", () => {
    const data = { until_end: true, duration: { seconds: 5 } };
    expect(fillVisibleFieldDefaults(playbackFields, data, false)).toEqual({
      values: data,
      changed: false,
    });
  });
});

describe("applyFieldVisibility", () => {
  it("removes the values of fields that get hidden", () => {
    expect(
      applyFieldVisibility(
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
      applyFieldVisibility(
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
    const fields = asEntries({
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
    });
    expect(
      applyFieldVisibility(fields, { a: false, x: 5 }, { a: true, x: 5 })
    ).toEqual({ data: { a: true, m: false, x: 5 }, hidden: new Set() });
  });

  it("gives defaults to fields shown by a restored default", () => {
    const fields = asEntries({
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
    });
    expect(
      applyFieldVisibility(fields, { enabled: false }, { enabled: true })
    ).toEqual({
      data: { enabled: true, mode: "clip", duration: 5 },
      hidden: new Set(),
    });
  });
});
