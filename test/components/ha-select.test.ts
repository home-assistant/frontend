import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/components/ha-select";
import type { HaSelect } from "../../src/components/ha-select";
import type { HaPickerField } from "../../src/components/ha-picker-field";
import type { HaSvgIcon } from "../../src/components/ha-svg-icon";

class MockResizeObserver {
  observe = vi.fn();

  unobserve = vi.fn();

  disconnect = vi.fn();
}

vi.stubGlobal("ResizeObserver", MockResizeObserver);

const ICON_A = "M1,1H2V2H1Z";
const ICON_B = "M3,3H4V4H3Z";

let selects: HaSelect[] = [];

const mountSelect = async (props: Partial<HaSelect>): Promise<HaSelect> => {
  const el = document.createElement("ha-select");
  Object.assign(el, props);
  document.body.append(el);
  selects.push(el);
  await el.updateComplete;
  return el;
};

const field = (el: HaSelect): HaPickerField =>
  el.shadowRoot!.querySelector("ha-picker-field")!;

// The icon is rendered next to the value, not as leading content of the field
const fieldIcon = async (el: HaSelect): Promise<HaSvgIcon | null> => {
  await field(el).updateComplete;
  expect(field(el).querySelector('[slot="start"]')).toBeNull();
  return field(el).shadowRoot!.querySelector<HaSvgIcon>(
    '[slot="headline"] ha-svg-icon'
  );
};

afterEach(() => {
  selects.forEach((el) => el.remove());
  selects = [];
});

describe("ha-select selected option icon", () => {
  const options = [
    { value: "a", label: "Option A", iconPath: ICON_A },
    { value: 2, label: "Option B", iconPath: ICON_B },
    { value: "c", label: "Option C" },
  ];

  it("shows the icon of the selected option in the field", async () => {
    const el = await mountSelect({ options, value: "a" });
    expect((await fieldIcon(el))?.path).toBe(ICON_A);
    expect(
      field(el)
        .shadowRoot!.querySelector('[slot="headline"]')!
        .textContent!.trim()
    ).toBe("Option A");

    el.value = 2;
    await el.updateComplete;
    expect((await fieldIcon(el))?.path).toBe(ICON_B);
  });

  it("shows the icon when disabled", async () => {
    const el = await mountSelect({ options, value: "a", disabled: true });
    expect(el.shadowRoot!.querySelector("ha-dropdown")).toBeNull();
    expect((await fieldIcon(el))?.path).toBe(ICON_A);
  });

  it("shows no icon when the selected option has none", async () => {
    const el = await mountSelect({ options, value: "c" });
    expect(await fieldIcon(el)).toBeNull();
  });

  it("shows no icon without a value or for an unknown value", async () => {
    const el = await mountSelect({ options });
    expect(await fieldIcon(el)).toBeNull();

    el.value = "unknown";
    await el.updateComplete;
    expect(await fieldIcon(el)).toBeNull();
  });

  it("shows no icon for simple options and slotted items", async () => {
    const simple = await mountSelect({ options: ["a", "b"], value: "a" });
    expect(await fieldIcon(simple)).toBeNull();

    const slotted = await mountSelect({ value: "a" });
    expect(await fieldIcon(slotted)).toBeNull();
  });
});
