import { describe, expect, it, vi } from "vitest";
import "../../src/components/ha-yaml-editor";
import type { HaYamlEditor } from "../../src/components/ha-yaml-editor";
import { mockLocalize } from "../fixtures/hass";

const NOT_MAPPING_ERROR = "ui.components.yaml-editor.error_not_mapping";

interface ChangeDetail {
  value: unknown;
  isValid: boolean;
  errorMsg?: string;
}

const createEditor = (props: Partial<HaYamlEditor> = {}): HaYamlEditor => {
  const el = document.createElement("ha-yaml-editor");
  Object.assign(el, props);
  (el as any)._i18n = { localize: mockLocalize };
  return el;
};

// Types `yaml` in the code editor and returns the event the editor fires
const typeYaml = (el: HaYamlEditor, yaml: string): ChangeDetail => {
  let detail: ChangeDetail | undefined;
  el.addEventListener(
    "value-changed",
    (ev) => {
      detail = (ev as CustomEvent<ChangeDetail>).detail;
    },
    { once: true }
  );
  (el as any)._onChange(
    new CustomEvent("value-changed", { detail: { value: yaml } })
  );
  return detail!;
};

const NOT_MAPPINGS: [string, string, unknown][] = [
  ["a string", "al", "al"],
  ["a quoted string", '"alias: Kitchen"', "alias: Kitchen"],
  ["a number", "42", 42],
  ["a boolean", "true", true],
  ["a list", "- alias: Kitchen", [{ alias: "Kitchen" }]],
  ["a flow list", "[1, 2]", [1, 2]],
  ["a timestamp", "2026-12-04", new Date("2026-12-04")],
];

const EMPTY: [string, string, unknown][] = [
  ["no text", "", {}],
  ["an empty document", "---\n# alias: Kitchen", null],
  ["an explicit null", "~", null],
  ["the word null", "null", null],
];

describe("ha-yaml-editor", () => {
  describe("with require-mapping", () => {
    it.each(NOT_MAPPINGS)("reports %s as invalid", (_name, yaml, value) => {
      const el = createEditor({ requireMapping: true });

      expect(typeYaml(el, yaml)).toEqual({
        value,
        isValid: false,
        errorMsg: NOT_MAPPING_ERROR,
      });
      expect(el.isValid).toBe(false);
    });

    it.each([
      ["a block mapping", "alias: Kitchen", { alias: "Kitchen" }],
      ["a flow mapping", "{alias: Kitchen}", { alias: "Kitchen" }],
      ["an empty mapping", "{}", {}],
    ])("accepts %s", (_name, yaml, value) => {
      const el = createEditor({ requireMapping: true });

      expect(typeYaml(el, yaml)).toEqual({
        value,
        isValid: true,
        errorMsg: undefined,
      });
      expect(el.isValid).toBe(true);
    });

    it.each(EMPTY)("accepts %s", (_name, yaml, value) => {
      const el = createEditor({ requireMapping: true });

      expect(typeYaml(el, yaml)).toEqual({
        value,
        isValid: true,
        errorMsg: undefined,
      });
    });

    it("keeps the parse error for YAML that does not parse", () => {
      const el = createEditor({ requireMapping: true });

      const detail = typeYaml(el, "alias: [");

      expect(detail.isValid).toBe(false);
      expect(detail.value).toBeUndefined();
      expect(detail.errorMsg).toContain("ui.components.yaml-editor.error:");
    });

    it.each([
      ["only a comment", "# alias: Kitchen"],
      ["only whitespace", "  \n"],
    ])("does not change the result for %s", (_name, yaml) => {
      expect(typeYaml(createEditor({ requireMapping: true }), yaml)).toEqual(
        typeYaml(createEditor(), yaml)
      );
    });

    it("marks the error in the code editor", () => {
      const el = createEditor({ requireMapping: true });
      const setYamlError = vi.fn();
      Object.defineProperty(el, "_codeEditor", { value: { setYamlError } });

      typeYaml(el, "al");
      expect(setYamlError).toHaveBeenLastCalledWith({
        reason: NOT_MAPPING_ERROR,
      });

      typeYaml(el, "alias: Kitchen");
      expect(setYamlError).toHaveBeenLastCalledWith(null);
    });

    it("is valid again once the YAML is a mapping", () => {
      const el = createEditor({ requireMapping: true });

      expect(typeYaml(el, "al").isValid).toBe(false);
      expect(typeYaml(el, "alias: Kitchen").isValid).toBe(true);
      expect(el.isValid).toBe(true);
    });
  });

  describe("without require-mapping", () => {
    it("does not require a mapping by default", () => {
      expect(createEditor().requireMapping).toBe(false);
    });

    it.each([...NOT_MAPPINGS, ...EMPTY])("accepts %s", (_name, yaml, value) => {
      const el = createEditor();

      expect(typeYaml(el, yaml)).toEqual({
        value,
        isValid: true,
        errorMsg: undefined,
      });
      expect(el.isValid).toBe(true);
    });
  });
});
