import { describe, expect, it } from "vitest";
import type { GaugeCardConfig } from "../../../../../src/panels/lovelace/cards/types";
import type { GaugeCardFormData } from "../../../../../src/panels/lovelace/editor/config-elements/hui-gauge-card-editor";
import { GaugeCardEditor } from "../../../../../src/panels/lovelace/editor/config-elements/hui-gauge-card-editor";

// These protect the YAML people already have. Old configs have to keep
// working, and a change made in the visual editor must only write the color
// format the user picked. Nobody would notice either breaking until a
// dashboard changed.

const editor = new GaugeCardEditor();

const formData = (data: Partial<GaugeCardFormData>): GaugeCardFormData => ({
  type: "gauge",
  entity: "sensor.power",
  display_type: "bar",
  color_mode: "color",
  ...data,
});

const SEVERITY = { green: 0, yellow: 50, red: 80 };
const SEGMENTS = [
  { from: 50, color: "orange" },
  { from: 0, color: "green" },
];
const SORTED_SEGMENTS = [
  { from: 0, color: "green" },
  { from: 50, color: "orange" },
];

describe("GaugeCardEditor.configToData", () => {
  it("reads needle as the display type", () => {
    const base: GaugeCardConfig = { type: "gauge", entity: "sensor.power" };
    expect(editor.configToData({ ...base, needle: true }).display_type).toBe(
      "needle"
    );
    expect(editor.configToData({ ...base, needle: false }).display_type).toBe(
      "bar"
    );
    expect(editor.configToData(base).display_type).toBe("bar");
  });

  // The card uses segments over severity when both are set.
  it("picks the color mode the card uses", () => {
    const base: GaugeCardConfig = { type: "gauge", entity: "sensor.power" };
    expect(
      editor.configToData({ ...base, severity: SEVERITY, segments: SEGMENTS })
        .color_mode
    ).toBe("segments");
    expect(
      editor.configToData({ ...base, severity: SEVERITY }).color_mode
    ).toBe("severity");
    expect(editor.configToData({ ...base, color: "red" }).color_mode).toBe(
      "color"
    );
    expect(editor.configToData(base).color_mode).toBe("color");
  });

  it("sorts the segments", () => {
    expect(
      editor.configToData({
        type: "gauge",
        entity: "sensor.power",
        segments: SEGMENTS,
      }).segments
    ).toEqual(SORTED_SEGMENTS);
  });
});

describe("GaugeCardEditor.dataToConfig", () => {
  it("does not write the form fields", () => {
    const config = editor.dataToConfig(formData({}));
    expect(config).not.toHaveProperty("display_type");
    expect(config).not.toHaveProperty("color_mode");
  });

  it("keeps only the single color in color mode", () => {
    expect(
      editor.dataToConfig(
        formData({
          color_mode: "color",
          color: "red",
          severity: SEVERITY,
          segments: SEGMENTS,
        })
      )
    ).toEqual({ type: "gauge", entity: "sensor.power", color: "red" });
  });

  it("keeps only the severity in severity mode", () => {
    expect(
      editor.dataToConfig(
        formData({
          color_mode: "severity",
          color: "red",
          severity: SEVERITY,
          segments: SEGMENTS,
        })
      )
    ).toEqual({ type: "gauge", entity: "sensor.power", severity: SEVERITY });
  });

  // The card reads all three levels.
  it("fills in missing severity levels with 0", () => {
    expect(
      editor.dataToConfig(
        formData({ color_mode: "severity", severity: { yellow: 50 } })
      ).severity
    ).toEqual({ green: 0, yellow: 50, red: 0 });
    expect(
      editor.dataToConfig(formData({ color_mode: "severity" })).severity
    ).toEqual({ green: 0, yellow: 0, red: 0 });
  });

  it("keeps only the sorted segments in segments mode", () => {
    expect(
      editor.dataToConfig(
        formData({
          color_mode: "segments",
          color: "red",
          severity: SEVERITY,
          segments: SEGMENTS,
        })
      )
    ).toEqual({
      type: "gauge",
      entity: "sensor.power",
      segments: SORTED_SEGMENTS,
    });
    expect(
      editor.dataToConfig(formData({ color_mode: "segments" })).segments
    ).toEqual([]);
  });
});

// The display type writes needle as the switch did: the key keeps its place,
// and Bar only writes needle: false when the config already had needle.
describe("GaugeCardEditor needle", () => {
  // The config editor recomputes the form data from the config after each
  // change.
  const change = (
    config: GaugeCardConfig,
    values: Partial<GaugeCardFormData>
  ): GaugeCardConfig =>
    editor.dataToConfig({ ...editor.configToData(config), ...values });

  it("adds no needle for a bar without needle", () => {
    const config = change(
      { type: "gauge", entity: "sensor.power", name: "Power" },
      { name: "Grid" }
    );
    expect(Object.keys(config)).toEqual(["type", "entity", "name"]);
  });

  it.each([true, false])("keeps needle: %s in its place", (needle) => {
    const config = change(
      { type: "gauge", entity: "sensor.power", needle, name: "Power" },
      { name: "Grid" }
    );
    expect(config.needle).toBe(needle);
    expect(Object.keys(config)).toEqual(["type", "entity", "needle", "name"]);
  });

  it("writes needle: true in the place of needle: false", () => {
    const config = change(
      { type: "gauge", entity: "sensor.power", needle: false, name: "Power" },
      { display_type: "needle" }
    );
    expect(config.needle).toBe(true);
    expect(Object.keys(config)).toEqual(["type", "entity", "needle", "name"]);
  });

  it("writes needle: true, then needle: false back to the bar", () => {
    const toNeedle = change(
      { type: "gauge", entity: "sensor.power" },
      { display_type: "needle" }
    );
    expect(toNeedle).toEqual({
      type: "gauge",
      entity: "sensor.power",
      needle: true,
    });
    expect(change(toNeedle, { display_type: "bar" })).toEqual({
      type: "gauge",
      entity: "sensor.power",
      needle: false,
    });
  });
});

// The previous editor also read green, yellow, and red at the top level of
// the config. The severity grid nests them, and the card config can't hold
// them at the top level, so the editor only reads them from severity.
describe("GaugeCardEditor severity levels", () => {
  it("rejects severity levels at the top level of the config", () => {
    for (const level of ["green", "yellow", "red"]) {
      expect(() =>
        editor.assertConfig({
          type: "gauge",
          entity: "sensor.power",
          [level]: 50,
        })
      ).toThrow();
    }
  });

  it("accepts severity levels in severity", () => {
    expect(() =>
      editor.assertConfig({
        type: "gauge",
        entity: "sensor.power",
        severity: SEVERITY,
      })
    ).not.toThrow();
  });
});

describe("GaugeCardEditor round trip", () => {
  const roundTrip = (config: GaugeCardConfig) =>
    editor.dataToConfig(editor.configToData(config));

  it.each<[string, GaugeCardConfig]>([
    ["a bare config", { type: "gauge", entity: "sensor.power" }],
    [
      "a needle with a single color",
      {
        type: "gauge",
        entity: "sensor.power",
        name: "Power",
        unit: "W",
        min: 0,
        max: 3000,
        needle: true,
        color: "red",
        theme: "dark",
      },
    ],
    ["severity", { type: "gauge", entity: "sensor.power", severity: SEVERITY }],
    [
      "sorted segments",
      {
        type: "gauge",
        entity: "sensor.power",
        needle: true,
        segments: SORTED_SEGMENTS,
      },
    ],
    [
      "actions",
      {
        type: "gauge",
        entity: "sensor.power",
        tap_action: { action: "navigate", navigation_path: "/energy" },
        hold_action: { action: "none" },
      },
    ],
  ])("keeps %s as it is", (_name, config) => {
    expect(roundTrip(config)).toEqual(config);
  });
});

describe("GaugeCardEditor.getActions", () => {
  // The gauge has nothing to toggle.
  it("offers the same actions as the card, without toggle", () => {
    const actions = [
      "more-info",
      "navigate",
      "url",
      "perform-action",
      "assist",
      "none",
    ];
    expect(editor.getActions()).toEqual({
      tap_action: { default: "more-info", actions },
      hold_action: { optional: true, actions },
      double_tap_action: { optional: true, actions },
    });
  });
});
