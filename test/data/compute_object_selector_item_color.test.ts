import { describe, expect, it } from "vitest";
import type { ObjectSelector, Selector } from "../../src/data/selector";
import { computeObjectSelectorItemColor } from "../../src/data/selector/compute_object_selector_item_color";

const selector = (
  colorSelector: Selector,
  colorField: string | null = "color"
): ObjectSelector => ({
  object: {
    color_field: colorField ?? undefined,
    multiple: true,
    fields: {
      from: { selector: { number: {} } },
      color: { selector: colorSelector },
    },
  },
});

// The row swatch must show the same colour as the colour picker, so a value
// with a `display_color` in `extra_options` resolves to that colour.
describe("computeObjectSelectorItemColor", () => {
  it("returns the raw value for a plain colour", () => {
    expect(
      computeObjectSelectorItemColor(selector({ ui_color: {} }), {
        color: "green",
      })
    ).toBe("green");
  });

  it("resolves an extra option to its display colour", () => {
    expect(
      computeObjectSelectorItemColor(
        selector({
          ui_color: {
            extra_options: [
              { value: "brand", label: "Brand", display_color: "#123456" },
            ],
          },
        }),
        { color: "brand" }
      )
    ).toBe("#123456");
  });

  it("keeps the raw value for an extra option without a display colour", () => {
    expect(
      computeObjectSelectorItemColor(
        selector({
          ui_color: { extra_options: [{ value: "brand", label: "Brand" }] },
        }),
        { color: "brand" }
      )
    ).toBe("brand");
  });

  it("returns nothing for none, state or an empty value", () => {
    const sel = selector({ ui_color: { include_none: true } });
    expect(computeObjectSelectorItemColor(sel, { color: "none" })).toBe(
      undefined
    );
    expect(computeObjectSelectorItemColor(sel, { color: "state" })).toBe(
      undefined
    );
    expect(computeObjectSelectorItemColor(sel, { color: "" })).toBe(undefined);
    expect(computeObjectSelectorItemColor(sel, {})).toBe(undefined);
  });

  it("returns nothing when color_field is unset or not a ui_color field", () => {
    expect(
      computeObjectSelectorItemColor(selector({ ui_color: {} }, null), {
        color: "green",
      })
    ).toBe(undefined);
    expect(
      computeObjectSelectorItemColor(selector({ text: {} }), {
        color: "green",
      })
    ).toBe(undefined);
    expect(
      computeObjectSelectorItemColor(selector({ ui_color: {} }, "missing"), {
        missing: "green",
      })
    ).toBe(undefined);
  });
});
