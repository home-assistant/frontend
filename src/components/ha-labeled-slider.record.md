---
component: Labeled slider
element: ha-labeled-slider
code:
  - src/components/ha-labeled-slider.ts
figma: "[open]"
related:
  - src/components/ha-slider.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Labeled slider

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-slider` with an optional title, icon and helper text.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **title**: the caption, with an asterisk when required.
2. **extra**: slot for extra content above the slider.
3. **icon**: optional `ha-icon` before the slider.
4. **slider**: an `ha-slider` in a wrapper that can show a background image.
5. **helper**: optional `ha-input-helper-text` below the slider.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` The slider shows its value tooltip, from `ha-slider`. There's no `labeled` property.
- `variant.2` Mismatch: `extra` is declared as a property but the code never reads it. The `extra` slot is always rendered.

**States** `[review]`

- `state.1` Disabled is passed to the slider.
- `state.2` Required is on by default, so the title gets an asterisk unless `required` is turned off.

**Behaviour** `[review]`

- `behaviour.1` Fires `value-changed` with the value as a number when the slider fires `change`, not while dragging.

**Content** `[review]`

- `content.1` Mismatch: the title is built from the caption as a string, so without a caption the title shows the text "undefined".

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the title is a plain `div` and isn't linked to the slider, so the slider gets no accessible name from it.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-slider` and passes min, max, step, disabled and value to it.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision          | Reason                                                                                       | By          |
| ---------- | ----------------- | -------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | `labeled` removed | `ha-slider` already shows the tooltip by default, so `labeled` did nothing. Agreed on Slack. | bramkragten |
