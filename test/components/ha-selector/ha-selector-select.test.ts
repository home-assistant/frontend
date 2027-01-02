import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HaSelectSelector } from "../../../src/components/ha-selector/ha-selector-select";
import { internationalizationContext } from "../../../src/data/context";
import type { SelectSelector } from "../../../src/data/selector";
import type { HomeAssistantInternationalization } from "../../../src/types";
import "../../../src/components/ha-selector/ha-selector-select";

// Only the values passed to the controls matter here, not how they render
vi.mock("../../../src/components/chips/ha-chip-set", () => ({}));
vi.mock("../../../src/components/chips/ha-input-chip", () => ({}));
vi.mock("../../../src/components/ha-checkbox", () => ({}));
vi.mock("../../../src/components/ha-dropdown-item", () => ({}));
vi.mock("../../../src/components/ha-generic-picker", () => ({}));
vi.mock("../../../src/components/ha-button", () => ({}));
vi.mock("../../../src/components/ha-input-helper-text", () => ({}));
vi.mock("../../../src/components/ha-select", () => ({}));
vi.mock("../../../src/components/ha-select-box", () => ({}));
vi.mock("../../../src/components/ha-sortable", () => ({}));
vi.mock("../../../src/components/ha-svg-icon", () => ({}));
vi.mock("../../../src/components/radio/ha-radio-group", () => ({}));
vi.mock("../../../src/components/radio/ha-radio-option", () => ({}));

const OPTIONS = ["turn_on", "turn_off", "toggle"];
const MANY_OPTIONS = Array.from({ length: 13 }, (_, i) => `option_${i}`);

const mount = async (
  select: SelectSelector["select"],
  props: Partial<HaSelectSelector>
) => {
  const host = document.createElement("div");
  document.body.append(host);
  new ContextProvider(host, {
    context: internationalizationContext,
    initialValue: {
      localize: (key: string) => key,
      locale: { language: "en" },
    } as unknown as HomeAssistantInternationalization,
  });
  const element = document.createElement("ha-selector-select");
  Object.assign(element, { selector: { select }, ...props });
  host.append(element);
  await element.updateComplete;
  return element.shadowRoot!;
};

const valueOf = (root: ShadowRoot, tag: string) =>
  (root.querySelector(tag) as unknown as { value?: unknown }).value;

afterEach(() => {
  document.body.replaceChildren();
});

describe("ha-selector-select default of a disabled field", () => {
  it.each([
    ["list", { options: OPTIONS }, "ha-radio-group", "turn_on"],
    [
      "dropdown",
      { options: OPTIONS, mode: "dropdown" },
      "ha-select",
      "turn_on",
    ],
    ["box", { options: OPTIONS, mode: "box" }, "ha-select-box", "turn_on"],
    [
      "custom value",
      { options: OPTIONS, custom_value: true },
      "ha-generic-picker",
      "turn_on",
    ],
    [
      "searchable dropdown",
      { options: MANY_OPTIONS },
      "ha-generic-picker",
      "option_1",
    ],
  ] as [string, SelectSelector["select"], string, string][])(
    "is shown in a %s, until the field has a value",
    async (_name, select, tag, placeholder) => {
      const shown = valueOf(
        await mount(select, { disabled: true, placeholder }),
        tag
      );
      expect(String(shown)).toContain(placeholder);

      const value = String(select!.options[2]);
      expect(
        String(
          valueOf(
            await mount(select, { disabled: true, placeholder, value }),
            tag
          )
        )
      ).toContain(value);
    }
  );

  it("checks every default of a multiple list", async () => {
    const root = await mount(
      { options: OPTIONS, multiple: true },
      { disabled: true, placeholder: ["turn_on", "toggle"] }
    );
    expect(
      [...root.querySelectorAll("ha-checkbox")].map((box) => box.checked)
    ).toEqual([true, false, true]);
  });

  // A default that looks selected but isn't saved can't be selected anymore,
  // and would be missing from the action without anyone noticing.
  it("is not shown in an editable field", async () => {
    const root = await mount({ options: OPTIONS }, { placeholder: "turn_on" });
    expect(valueOf(root, "ha-radio-group")).toBeUndefined();
  });
});
