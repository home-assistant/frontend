import { describe, expect, it } from "vitest";
import type { ScriptConfig } from "../../src/data/script";
import { normalizeScriptConfig } from "../../src/data/script";

describe("normalizeScriptConfig", () => {
  it("renames a legacy service key", () => {
    const config = normalizeScriptConfig({
      alias: "Hall",
      sequence: [
        { service: "light.turn_on", target: { entity_id: "light.hall" } },
      ],
    } as any);

    expect(config.sequence).toEqual([
      { action: "light.turn_on", target: { entity_id: "light.hall" } },
    ]);
  });

  it("wraps a single action in a list", () => {
    const config = normalizeScriptConfig({
      alias: "Hall",
      sequence: { service: "light.turn_on" },
    } as any);

    expect(config.sequence).toEqual([{ action: "light.turn_on" }]);
  });

  it("renames legacy service keys in nested actions", () => {
    const config = normalizeScriptConfig({
      alias: "Hall",
      sequence: [
        {
          if: [{ condition: "state", entity_id: "light.hall", state: "on" }],
          then: [{ service: "light.turn_off" }],
          else: [{ service: "light.turn_on" }],
        },
        {
          choose: [{ conditions: [], sequence: [{ service: "light.toggle" }] }],
          default: [{ service: "scene.turn_on" }],
        },
        { repeat: { count: 2, sequence: [{ service: "light.toggle" }] } },
        { parallel: [{ sequence: [{ service: "light.toggle" }] }] },
      ],
    } as any);

    expect(config.sequence).toEqual([
      {
        if: [{ condition: "state", entity_id: "light.hall", state: "on" }],
        then: [{ action: "light.turn_off" }],
        else: [{ action: "light.turn_on" }],
      },
      {
        choose: [{ conditions: [], sequence: [{ action: "light.toggle" }] }],
        default: [{ action: "scene.turn_on" }],
      },
      { repeat: { count: 2, sequence: [{ action: "light.toggle" }] } },
      { parallel: [{ sequence: [{ action: "light.toggle" }] }] },
    ]);
  });

  it("keeps action when both action and service are set", () => {
    const config = normalizeScriptConfig({
      alias: "Hall",
      sequence: [{ action: "light.turn_on", service: "light.turn_off" }],
    } as any);

    expect(config.sequence).toEqual([{ action: "light.turn_on" }]);
  });

  it("leaves an up-to-date config as it is", () => {
    const config: ScriptConfig = {
      alias: "Hall",
      sequence: [
        {
          action: "light.turn_on",
          target: { entity_id: "light.hall" },
          data: { brightness: 255 },
        },
        { if: [], then: [{ action: "light.turn_off" }] },
      ],
      mode: "single",
    };
    const expected = structuredClone(config);

    const normalized = normalizeScriptConfig(config);

    expect(normalized).toEqual(expected);
    expect(Object.keys(normalized)).toEqual(Object.keys(expected));
    expect(Object.keys(normalized.sequence[0])).toEqual(
      Object.keys(expected.sequence[0])
    );
  });

  it("accepts a config without a sequence", () => {
    const config = { use_blueprint: { path: "confirmable.yaml" } };

    expect(normalizeScriptConfig(config)).toEqual({
      use_blueprint: { path: "confirmable.yaml" },
    });
  });
});
