import { render } from "lit";
import { describe, expect, test, vi } from "vitest";

import type { HaYamlEditor } from "../../../../src/components/ha-yaml-editor";
import "../../../../src/panels/config/automation/ha-automation-editor";
import type { HaAutomationEditor } from "../../../../src/panels/config/automation/ha-automation-editor";
import "../../../../src/panels/config/script/ha-script-editor";
import type { HaScriptEditor } from "../../../../src/panels/config/script/ha-script-editor";
import { createMockHass, mockLocalize } from "../../../fixtures/hass";

const AUTOMATION = {
  id: "kitchen",
  alias: "Kitchen",
  triggers: [{ trigger: "state", entity_id: "light.kitchen", to: "on" }],
  conditions: [],
  actions: [{ action: "light.turn_on", target: { entity_id: "light.hall" } }],
  mode: "single",
};

const SCRIPT = {
  alias: "Hall",
  sequence: [{ action: "light.turn_on", target: { entity_id: "light.hall" } }],
  mode: "single",
};

const NOT_MAPPING_ERROR = "ui.components.yaml-editor.error_not_mapping";

type Editor = HaAutomationEditor | HaScriptEditor;

const EDITORS: [Editor["localName"], unknown][] = [
  ["ha-automation-editor", AUTOMATION],
  ["ha-script-editor", SCRIPT],
];

// Loads the editor in YAML mode and returns it with its rendered YAML editor
const loadYamlMode = async (
  tag: Editor["localName"],
  config: unknown
): Promise<{ el: Editor; yamlEditor: HaYamlEditor }> => {
  const el = document.createElement(tag) as Editor;
  const hass = createMockHass();
  (hass as any).callApi = vi.fn(async () => structuredClone(config));
  el.hass = hass;
  Object.defineProperty(el, "isConnected", {
    configurable: true,
    get: () => true,
  });
  await (el as any).loadConfig("kitchen");
  (el as any).mode = "yaml";

  const container = document.createElement("div");
  render((el as any).render(), container, { host: el });
  const yamlEditor = container.querySelector("ha-yaml-editor")!;
  (yamlEditor as any)._i18n = { localize: mockLocalize };
  return { el, yamlEditor };
};

const typeYaml = (yamlEditor: HaYamlEditor, yaml: string) =>
  (yamlEditor as any)._onChange(
    new CustomEvent("value-changed", { detail: { value: yaml } })
  );

describe.each(EDITORS)("%s YAML mode", (tag, config) => {
  test("requires the YAML to be a mapping", async () => {
    const { yamlEditor } = await loadYamlMode(tag, config);

    expect(yamlEditor.requireMapping).toBe(true);
  });

  test.each([
    ["a string", "al"],
    ["a number", "42"],
    ["a boolean", "true"],
    ["a list", "- alias: Kitchen"],
  ])("shows an error for %s and keeps the config", async (_name, yaml) => {
    const { el, yamlEditor } = await loadYamlMode(tag, config);
    const before = structuredClone((el as any).config);

    typeYaml(yamlEditor, yaml);

    expect((el as any).yamlErrors).toBe(NOT_MAPPING_ERROR);
    expect((el as any).config).toEqual(before);
  });

  test("clears the error once the YAML is a mapping", async () => {
    const { el, yamlEditor } = await loadYamlMode(tag, config);

    typeYaml(yamlEditor, "al");
    typeYaml(yamlEditor, "alias: Bedroom");

    expect((el as any).yamlErrors).toBeUndefined();
    expect((el as any).config.alias).toBe("Bedroom");
  });
});
