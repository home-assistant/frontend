import { describe, expect, test } from "vitest";

import "../../../../src/panels/config/scene/ha-scene-editor";

describe("scene editor live mode", () => {
  test("keeps the scene's state for an unavailable entity", () => {
    const el = document.createElement("ha-scene-editor") as any;
    el._config = {
      name: "Evening",
      entities: {
        "light.desk": { state: "on", brightness: 120 },
        "light.lamp": { state: "off" },
        // scenes.yaml is parsed as YAML 1.1, so an unquoted off is false.
        "switch.fan": false,
        "input_text.note": "",
      },
    };
    el._entities = [
      "light.desk",
      "light.lamp",
      "switch.fan",
      "input_text.note",
    ];
    el._states = {
      "light.desk": { state: "unavailable", attributes: {} },
      "light.lamp": { state: "on", attributes: { brightness: 200 } },
      "switch.fan": { state: "unavailable", attributes: {} },
      "input_text.note": { state: "unavailable", attributes: {} },
    };

    expect(el._calculateStates()).toEqual({
      "light.desk": { state: "on", brightness: 120 },
      "light.lamp": { state: "on", brightness: 200 },
      "switch.fan": false,
      "input_text.note": "",
    });
  });

  test("only keeps metadata for the entities it saves", () => {
    const el = document.createElement("ha-scene-editor") as any;
    el._config = {
      name: "Evening",
      entities: { "light.desk": { state: "on" } },
    };
    el._entities = ["light.desk", "light.lamp"];
    el._single_entities = ["light.desk", "light.lamp"];
    el._states = {
      "light.desk": { state: "unavailable", attributes: {} },
      "light.lamp": { state: "unavailable", attributes: {} },
    };

    el._generateConfigFromLive();

    expect(el._config.entities).toEqual({ "light.desk": { state: "on" } });
    expect(el._config.metadata).toEqual({
      "light.desk": { entity_only: true },
    });
  });
});
