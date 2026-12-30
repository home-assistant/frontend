import type { ObjectSelector } from "../selector";

/** Values of a `ui_color` field that are choices, not colours. */
const NON_COLOR_VALUES = new Set(["none", "state"]);

/**
 * Colour of an object selector item, from the field named by `color_field`.
 *
 * Returns `undefined` when `color_field` is not set, does not name a
 * `ui_color` field, the item has no value for it, or the value is "none" or
 * "state". A value with a `display_color` in the field's `extra_options` is
 * replaced by that `display_color`, as `ha-color-picker` does.
 */
export const computeObjectSelectorItemColor = (
  selector: ObjectSelector,
  item: Record<string, unknown> | undefined
): string | undefined => {
  const colorField = selector.object?.color_field;
  const fieldSelector = colorField
    ? selector.object?.fields?.[colorField]?.selector
    : undefined;
  if (!colorField || !fieldSelector || !("ui_color" in fieldSelector)) {
    return undefined;
  }
  const value = item?.[colorField];
  if (typeof value !== "string" || !value || NON_COLOR_VALUES.has(value)) {
    return undefined;
  }
  const extraOption = fieldSelector.ui_color?.extra_options?.find(
    (option) => option.value === value
  );
  return extraOption?.display_color || value;
};
