import { LitElement } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConfigPath } from "../../../../src/common/util/config-path";
import type { Blueprints } from "../../../../src/data/blueprint";
import type { ConfigValidationError } from "../../../../src/data/config";
import type { HaBlueprintAutomationEditor } from "../../../../src/panels/config/automation/blueprint-automation-editor";
import type { HaBlueprintScriptEditor } from "../../../../src/panels/config/script/blueprint-script-editor";

// The editor only places the errors, the inputs themselves are not rendered
vi.mock("../../../../src/components/ha-blueprint-picker", () => ({}));
vi.mock("../../../../src/components/ha-button", () => ({}));
vi.mock("../../../../src/components/ha-markdown", () => ({}));
vi.mock("../../../../src/components/ha-selector/ha-selector", () => ({}));
customElements.define("ha-selector", class extends LitElement {});
await import("../../../../src/panels/config/script/blueprint-script-editor");
await import("../../../../src/panels/config/automation/blueprint-automation-editor");

const BLUEPRINTS: Blueprints = {
  "test.yaml": {
    metadata: {
      domain: "script",
      name: "Test",
      input: {
        plain: { name: "Plain", default: 1 },
        hidden: { name: "Hidden", default: 1, visible: false },
        advanced: {
          name: "Advanced",
          collapsed: true,
          input: { in_section: { name: "In section", default: 1 } },
        },
        other_section: {
          collapsed: true,
          input: { untouched: { default: 1 } },
        },
      },
    },
  },
  "broken.yaml": { error: "Invalid blueprint" },
};

const validationError = (
  message: string,
  path: ConfigPath
): ConfigValidationError => ({
  message,
  path,
  code: null,
  translation_key: null,
  translation_domain: null,
  translation_placeholders: {},
});

const ERRORS = [
  validationError("plain is bad", ["use_blueprint", "input", "plain"]),
  validationError("item is bad", ["use_blueprint", "input", "in_section", 1]),
  validationError("hidden is bad", ["use_blueprint", "input", "hidden"]),
  validationError("unknown is bad", ["use_blueprint", "input", "unknown"]),
  validationError("blueprint is bad", ["use_blueprint"]),
  validationError("mode is bad", ["mode"]),
];

let editor: HaBlueprintScriptEditor | HaBlueprintAutomationEditor | undefined;

const mount = async (
  path: string,
  errors: ConfigValidationError[],
  {
    tag = "blueprint-script-editor",
    description,
    state,
  }: {
    tag?: "blueprint-script-editor" | "blueprint-automation-editor";
    description?: string;
    state?: string;
  } = {}
) => {
  editor = document.createElement(tag);
  editor.hass = {
    localize: (key: string) => key,
    callWS: async () => BLUEPRINTS,
  } as unknown as HaBlueprintScriptEditor["hass"];
  // A stored blueprint instance: only `use_blueprint` and the description
  editor.config = {
    description,
    use_blueprint: { path },
  } as unknown as HaBlueprintScriptEditor["config"];
  if (state) {
    (editor as HaBlueprintAutomationEditor).stateObj = {
      entity_id: "automation.test",
      state,
    } as unknown as HaBlueprintAutomationEditor["stateObj"];
  }
  editor.configErrors = errors;
  document.body.append(editor);
  // The blueprints are fetched after the first render
  await editor.updateComplete;
  await editor.updateComplete;
  return editor.shadowRoot!;
};

const alertLines = (alert: Element | null | undefined) =>
  alert
    ? [...alert.querySelectorAll("div")].map((line) => line.textContent)
    : [];

const inputAlert = (root: ShadowRoot, key: string) =>
  [...root.querySelectorAll("ha-selector")]
    .find((selector) => (selector as unknown as { key: string }).key === key)
    ?.parentElement?.querySelector("ha-alert");

const topAlert = (root: ShadowRoot) =>
  [...root.children].find((element) =>
    element.classList.contains("errors-alert")
  );

// What the editor shows above its inputs, top to bottom
const layout = (root: ShadowRoot) =>
  [...root.children]
    .filter((element) => element.localName !== "style")
    .map((element) => {
      if (element.localName === "ha-alert") {
        return element.classList.contains("errors-alert")
          ? "errors"
          : element.getAttribute("alert-type");
      }
      if (element.localName === "ha-markdown") {
        return element.className;
      }
      return element.getAttribute("slot") ?? element.localName;
    });

const sections = (root: ShadowRoot) =>
  [...root.querySelectorAll("ha-expansion-panel")].map(
    (panel) => (panel as unknown as { expanded: boolean }).expanded
  );

afterEach(() => {
  editor?.remove();
  editor = undefined;
});

describe("blueprint editor errors", () => {
  it("show at their input, or above the card when it isn't shown", async () => {
    const root = await mount("test.yaml", ERRORS);

    expect(alertLines(inputAlert(root, "plain"))).toEqual(["plain is bad"]);
    expect(alertLines(inputAlert(root, "in_section"))).toEqual([
      "[1]: item is bad",
    ]);
    expect(inputAlert(root, "untouched")).toBeNull();
    expect(alertLines(topAlert(root))).toEqual([
      "input.hidden: hidden is bad",
      "input.unknown: unknown is bad",
      "blueprint is bad",
      "mode: mode is bad",
    ]);
  });

  it("open the section of their input, which stays open", async () => {
    const root = await mount("test.yaml", []);
    expect(sections(root)).toEqual([false, false]);

    editor!.configErrors = ERRORS;
    await editor!.updateComplete;
    expect(sections(root)).toEqual([true, false]);

    editor!.configErrors = [];
    await editor!.updateComplete;
    expect(sections(root)).toEqual([true, false]);
    expect(root.querySelector("ha-alert")).toBeNull();
  });

  it.each([
    {
      name: "a disabled automation",
      tag: "blueprint-automation-editor" as const,
      state: "off",
      expected: ["slot", "info", "errors", "description", "ha-card", "fab"],
    },
    {
      name: "an enabled automation",
      tag: "blueprint-automation-editor" as const,
      state: "on",
      expected: ["slot", "errors", "description", "ha-card", "fab"],
    },
    {
      name: "a script",
      tag: "blueprint-script-editor" as const,
      state: undefined,
      expected: ["slot", "errors", "description", "ha-card", "fab"],
    },
  ])(
    "of $name show after its alerts and before its description",
    async ({ tag, state, expected }) => {
      const root = await mount("test.yaml", ERRORS, {
        tag,
        state,
        description: "Instance description",
      });

      expect(layout(root)).toEqual(expected);
    }
  );

  it("all show above the card when the blueprint failed to load", async () => {
    const root = await mount("broken.yaml", ERRORS.slice(0, 2));

    expect(alertLines(topAlert(root))).toEqual([
      "input.plain: plain is bad",
      "input.in_section[1]: item is bad",
    ]);
  });
});
