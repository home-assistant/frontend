import { beforeEach, describe, expect, test, vi } from "vitest";

import { navigate } from "../../../../src/common/navigate";
import type * as NavigateModule from "../../../../src/common/navigate";
import type { ScriptConfig } from "../../../../src/data/script";
import { getScriptEditorInitData } from "../../../../src/data/script";
import "../../../../src/panels/config/script/ha-script-picker";
import { createMockHass } from "../../../fixtures/hass";

vi.mock("../../../../src/common/navigate", async (importOriginal) => {
  const actual = await importOriginal<typeof NavigateModule>();
  return {
    ...actual,
    navigate: vi.fn(),
  };
});

const SCRIPT_CONFIG: ScriptConfig = {
  alias: "Morning routine",
  description: "Starts the day",
  icon: "mdi:weather-sunset-up",
  mode: "queued",
  max: 3,
  sequence: [{ action: "light.turn_on", target: { entity_id: "light.bed" } }],
};

const duplicate = async (fileConfig: ScriptConfig | undefined) => {
  const el = document.createElement("ha-script-picker") as any;
  const hass = createMockHass();
  // The REST API only knows the scripts in scripts.yaml, a script from
  // elsewhere in the YAML configuration gives a 404.
  (hass as any).callApi = vi.fn(async () => {
    if (!fileConfig) {
      throw { status_code: 404 };
    }
    return fileConfig;
  });
  (hass as any).callWS = vi.fn(async () => ({ config: SCRIPT_CONFIG }));
  el.hass = hass;
  el._entityReg = [
    { entity_id: "script.morning_routine", unique_id: "morning_routine" },
  ];

  await el._duplicate({ entity_id: "script.morning_routine" });

  return hass;
};

describe("script picker duplicate", () => {
  beforeEach(() => {
    vi.mocked(navigate).mockClear();
    getScriptEditorInitData();
  });

  test("clears the alias of a script from scripts.yaml", async () => {
    const hass = await duplicate(SCRIPT_CONFIG);

    expect(hass.callApi).toHaveBeenCalledWith(
      "GET",
      "config/script/config/morning_routine"
    );
    expect(hass.callWS).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith("/config/script/edit/new");
    expect(getScriptEditorInitData()).toEqual({
      ...SCRIPT_CONFIG,
      alias: undefined,
    });
  });

  test("clears the alias of a YAML-only script", async () => {
    const hass = await duplicate(undefined);

    expect(hass.callWS).toHaveBeenCalledWith({
      type: "script/config",
      entity_id: "script.morning_routine",
    });
    expect(navigate).toHaveBeenCalledWith("/config/script/edit/new");
    expect(getScriptEditorInitData()).toEqual({
      ...SCRIPT_CONFIG,
      alias: undefined,
    });
  });
});
