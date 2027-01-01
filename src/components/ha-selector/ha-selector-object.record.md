---
component: Object selector
element: ha-selector-object
code:
  - src/components/ha-selector/ha-selector-object.ts
figma: "[open]"
related:
  - src/components/ha-yaml-editor.record.md
  - src/components/ha-sortable.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Object selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows a list of items edited in a form dialog when the selector has fields, else `ha-yaml-editor`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional, above the items.
2. **item**: a row with an optional drag handle, an optional colour swatch, a label, an optional description, and edit and delete buttons.
3. **add button**: opens the form dialog.
4. **YAML editor**: when the selector has no fields, with optional helper text.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Fields, multiple: a list of items, reorderable unless the selector turns it off.
- `variant.2` Fields, single: one item, or an add button when empty.
- `variant.3` No fields: a YAML editor.

**States** `[review]`

- `state.1` Disabled makes the YAML editor read-only.

**Behaviour** `[review]`

- `behaviour.1` Add and edit open a form dialog. New items start from the field defaults.
- `behaviour.2` Deleting the single item sets the value to an empty string.
- `behaviour.3` The YAML editor only fires valid values, and follows value changes from outside.

**Content** `[review]`

- `content.1` The item label is the label field when the selector names one, else all field values joined with a dot.
- `content.2` Field values are formatted and can be translated through the selector's translation key.
- `content.3` Delete shows a bin icon for a list and a close icon for a single item.
- `content.4` The helper text only shows with the YAML editor.
- `content.5` When the selector's colour field names a `ui_color` field, the item shows a colour swatch of that field's value. The item label does not change and still names the colour.
- `content.6` No swatch shows when the item has no value for the colour field, or when the value is "none" or "state". No space is kept for it.
- `content.7` A value with a display colour in the field's extra options shows that display colour, like the colour picker.
- `content.8` `[open]` The drag handle and the colour swatch both sit in the start slot, handle first. Precedent: the home shortcuts editor shows a drag handle, a coloured icon, the label and the actions in that order.
- `content.9` `[open]` The colour swatch is a rounded square, the same as in the label picker. The colour picker in the form dialog shows the same rounded square for the same colour.

**Accessibility** `[review]`

- `accessibility.1` Edit and delete buttons have localised labels.
- `accessibility.2` Reordering uses the drag handle. The code has no keyboard alternative.
- `accessibility.3` The colour swatch is hidden from assistive technology, because the item label already names the colour.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `object` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders a sortable list with `ha-sortable`, or `ha-yaml-editor`. It opens items in the form dialog. The colour swatch comes from `renderColorBadge` in `src/common/color/render-color-badge.ts`, and its colour from `computeObjectSelectorItemColor` in `src/data/selector/compute_object_selector_item_color.ts`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                                                                                 | Reason                                                                                  | By                                                                        |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| before record | Field labels fall back to the older translation key without `.name`                                                                                      | Backward compatibility                                                                  | code comment                                                              |
| 2026-12-20    | Opt-in colour field shows a colour swatch in the item, used by the gauge and bar gauge segment editors. Proposal, `content.8` and `content.9` still open | Segments showed only the colour name, so the colour order could not be seen at a glance | [proposal, #57133](https://github.com/home-assistant/frontend/pull/57133) |
