import { describe, expect, test, vi } from "vitest";

import type * as NavigateModule from "../../../../src/common/navigate";
import type { ScriptConfig } from "../../../../src/data/script";
import { showScriptEditor } from "../../../../src/data/script";
import "../../../../src/panels/config/script/ha-script-editor";
import type { HaScriptEditor } from "../../../../src/panels/config/script/ha-script-editor";
import { createMockEntityState, createMockHass } from "../../../fixtures/hass";

vi.mock("../../../../src/common/navigate", async (importOriginal) => {
  const actual = await importOriginal<typeof NavigateModule>();
  return {
    ...actual,
    navigate: vi.fn(),
  };
});

const LEGACY_SEQUENCE = [
  { service: "light.turn_on", target: { entity_id: "light.hall" } },
  {
    if: [{ condition: "state", entity_id: "light.hall", state: "on" }],
    then: [{ service: "light.turn_off" }],
  },
];

const MIGRATED_SEQUENCE = [
  { action: "light.turn_on", target: { entity_id: "light.hall" } },
  {
    if: [{ condition: "state", entity_id: "light.hall", state: "on" }],
    then: [{ action: "light.turn_off" }],
  },
];

const createEditor = (): HaScriptEditor => {
  const el = document.createElement("ha-script-editor") as HaScriptEditor;
  el.hass = createMockHass();
  return el;
};

// Opens the editor for a new script, like navigating to /config/script/edit/new
const openNewScript = (initData?: Parameters<typeof showScriptEditor>[0]) => {
  const el = createEditor();
  showScriptEditor(initData);
  (el as any).updated(new Map([["scriptId", "previous"]]));
  return el;
};

const editYaml = (el: HaScriptEditor, value: unknown) =>
  (el as any)._yamlChanged({
    stopPropagation: () => undefined,
    detail: { isValid: true, value },
  });

const getConfig = (el: HaScriptEditor): ScriptConfig => (el as any).config;

describe("script editor config normalization", () => {
  test.each([
    {
      name: "legacy service keys",
      sequence: structuredClone(LEGACY_SEQUENCE),
      expected: MIGRATED_SEQUENCE,
    },
    {
      name: "a single action instead of a list",
      sequence: { service: "light.turn_on" },
      expected: [{ action: "light.turn_on" }],
    },
    {
      name: "an up-to-date config",
      sequence: structuredClone(MIGRATED_SEQUENCE),
      expected: MIGRATED_SEQUENCE,
    },
  ])("YAML editor normalizes $name", ({ sequence, expected }) => {
    const el = openNewScript();

    editYaml(el, { alias: "Hall", sequence, mode: "single" });

    expect(getConfig(el)).toEqual({
      alias: "Hall",
      sequence: expected,
      mode: "single",
    });
    expect(Object.keys(getConfig(el))).toEqual(["alias", "sequence", "mode"]);
  });

  test.each([
    {
      name: "legacy service keys",
      sequence: structuredClone(LEGACY_SEQUENCE),
      expected: MIGRATED_SEQUENCE,
    },
    {
      name: "a single action instead of a list",
      sequence: { service: "light.turn_on" },
      expected: [{ action: "light.turn_on" }],
    },
    {
      name: "an up-to-date config",
      sequence: structuredClone(MIGRATED_SEQUENCE),
      expected: MIGRATED_SEQUENCE,
    },
  ])("new script init data normalizes $name", ({ sequence, expected }) => {
    const el = openNewScript({
      alias: "Hall",
      sequence,
      mode: "single",
    } as any);

    expect(getConfig(el)).toEqual({
      alias: "Hall",
      sequence: expected,
      mode: "single",
    });
    expect(Object.keys(getConfig(el))).toEqual(["alias", "sequence", "mode"]);
    expect(el.isDirtyState).toBe(true);
  });

  test("new script without init data starts with an empty sequence", () => {
    const el = openNewScript();

    expect(getConfig(el)).toEqual({ sequence: [] });
    expect(el.isDirtyState).toBe(false);
  });

  test("new script from a blueprint gets no sequence", () => {
    const el = openNewScript({ use_blueprint: { path: "confirmable.yaml" } });

    expect(getConfig(el)).toEqual({
      use_blueprint: { path: "confirmable.yaml" },
    });
  });
});

describe("script editor save IDs", () => {
  test.each([
    {
      alias: "냉난방 통합제어",
      slug: "naengnanbang_tonghabjeeo",
      occupied: false,
    },
    { alias: "照明をつける", slug: "zhao_ming_wotukeru", occupied: true },
  ])(
    "uses the server-generated ID for $alias",
    async ({ alias, slug, occupied }) => {
      const el = openNewScript();
      editYaml(el, { alias, sequence: [] });
      const callWS = vi.fn().mockResolvedValue({ slug });
      const callApi = vi.fn().mockResolvedValue(undefined);
      Object.assign(el.hass, { callWS, callApi });
      if (occupied) {
        const entityId = `script.${slug}`;
        el.hass.states[entityId] = createMockEntityState(entityId, "off");
      }

      await (el as any)._handleSaveScript();

      expect(callApi).toHaveBeenCalledWith(
        "POST",
        `config/script/config/${slug}${occupied ? "_2" : ""}`,
        getConfig(el)
      );
      expect(callWS).toHaveBeenCalledWith({ type: "slugify", text: alias });
    }
  );

  test("preserves the ID when saving an existing script", async () => {
    const el = openNewScript();
    editYaml(el, { alias: "打开灯", sequence: [] });
    el.scriptId = "existing_script";
    const callWS = vi.fn();
    const callApi = vi.fn().mockResolvedValue(undefined);
    Object.assign(el.hass, { callWS, callApi });

    await (el as any)._handleSaveScript();

    expect(callWS).not.toHaveBeenCalled();
    expect(callApi).toHaveBeenCalledWith(
      "POST",
      "config/script/config/existing_script",
      getConfig(el)
    );
  });

  test("ignores a second save while requesting the script ID", async () => {
    const el = openNewScript();
    editYaml(el, { alias: "打开灯", sequence: [] });
    const callWS = vi.fn().mockResolvedValue({ slug: "da_kai_deng" });
    const callApi = vi.fn().mockResolvedValue(undefined);
    Object.assign(el.hass, { callWS, callApi });

    const save = (el as any)._handleSaveScript();
    const secondSave = (el as any)._handleSaveScript();
    await Promise.all([save, secondSave]);

    expect(callWS).toHaveBeenCalledTimes(1);
    expect(callApi).toHaveBeenCalledTimes(1);
  });
});
