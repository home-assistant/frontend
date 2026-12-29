---
component: Number selector
element: ha-selector-number
code:
  - src/components/ha-selector/ha-selector-number.ts
figma: "[open]"
related:
  - src/components/ha-slider.record.md
  - src/components/input/ha-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Number selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-input` as a number field, with `ha-slider` in slider mode.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: slider mode only, plain text with an asterisk when required.
2. **slider**: slider mode only, with value labels and optional tick marks.
3. **field**: number field, with an optional colour swatch at the start and the unit at the end.
4. **helper**: optional helper text.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Mode: `slider` (default when the selector has a min and a max) or `box`.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` With step `any`, the slider step is a power of ten that splits the range into about a hundred steps.
- `behaviour.2` The slider shows the placeholder when there is no value.
- `behaviour.3` An empty or invalid entry becomes no value.
- `behaviour.4` The keypad is decimal or numeric depending on the step. On Safari it is left unset when negatives are allowed.
- `behaviour.5` Validity comes from the number field.

**Content** `[review]`

- `content.1` In box mode the unit is translated through the selector's translation key.
- `content.2` When the selector has a colour swatch, the field shows a swatch of that colour at the start, in box mode only. The label does not change and still names the colour.
- `content.3` The colour swatch sits in the start slot of the number field, before the value, and the label moves past it. It is the same rounded square as in the object selector items and the label picker. Precedent: the gauge and bar gauge segment editors show a swatch in each segment item.

**Accessibility** `[review]`

- `accessibility.1` Mismatch: in slider mode the label is plain text and neither the slider nor the number field gets it, so both have no accessible name from the label.
- `accessibility.2` The colour swatch is hidden from assistive technology, because the label already names the colour.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `number` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-slider` and `ha-input` side by side, or `ha-input` alone in box mode. The colour swatch comes from `renderColorBadge` in `src/common/color/render-color-badge.ts`. `color_swatch` is a frontend-only option: Core does not know it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                        | Reason                                                                                                                                                                                             | By           |
| ------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | On Safari, the keypad mode is left unset when negatives are allowed                             | The iOS and iPadOS number keypads have no minus key; the keyboard Safari shows without it does                                                                                                     | code comment |
| 2026-12-28    | In box mode, the field can show a swatch of a theme colour, and the label keeps the colour name | A custom theme may not use the colour the label names, and colour shouldn't be the only signal. Decided in [#57221](https://github.com/home-assistant/frontend/pull/57221#issuecomment-8150587367) | mbb365       |
