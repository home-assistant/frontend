import { describe, expect, it } from "vitest";
import { orderProperties } from "../../../../../src/common/util/order-properties";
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

// The card shows no needle without the key, so the display type only writes
// needle: true. Writing needle: false would only add a line to the YAML.
describe("GaugeCardEditor display type", () => {
  // The config editor recomputes the form data from the config after each
  // change.
  const change = (
    config: GaugeCardConfig,
    values: Partial<GaugeCardFormData>
  ): GaugeCardConfig =>
    editor.dataToConfig({ ...editor.configToData(config), ...values });

  it("adds no needle for a bar without needle", () => {
    expect(
      change(
        { type: "gauge", entity: "sensor.power", name: "Power" },
        { name: "Grid" }
      )
    ).toEqual({ type: "gauge", entity: "sensor.power", name: "Grid" });
  });

  it("keeps needle: true for the needle", () => {
    expect(
      change(
        { type: "gauge", entity: "sensor.power", needle: true },
        { name: "Grid" }
      ).needle
    ).toBe(true);
  });

  it("writes needle: true in place of needle: false", () => {
    expect(
      change(
        { type: "gauge", entity: "sensor.power", needle: false },
        { display_type: "needle" }
      ).needle
    ).toBe(true);
  });

  it("writes needle: true, then removes needle for the bar", () => {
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

  // An existing needle: false shows as no needle, and goes away on the first
  // change.
  it("drops needle: false", () => {
    const config: GaugeCardConfig = {
      type: "gauge",
      entity: "sensor.power",
      needle: false,
    };
    expect(editor.configToData(config).needle).toBe(false);
    expect(roundTrip(config)).toEqual({
      type: "gauge",
      entity: "sensor.power",
    });
  });
});

// The config editor saves the keys in this order. The struct order decides
// it, so moving a field in the struct would silently reorder every saved
// gauge YAML.
describe("GaugeCardEditor.configKeyOrder", () => {
  it("saves the entity first, like the tile card", () => {
    const config = {
      tap_action: { action: "none" },
      needle: true,
      severity: SEVERITY,
      grid_options: { columns: 6, rows: 3 },
      name: "Power",
      entity: "sensor.power",
      type: "gauge",
    };
    expect(Object.keys(orderProperties(config, editor.configKeyOrder))).toEqual(
      [
        "type",
        "grid_options",
        "entity",
        "name",
        "severity",
        "needle",
        "tap_action",
      ]
    );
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
