---
component: Select box
element: ha-select-box
code:
  - src/components/ha-select-box.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Select box

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A grid of options as boxes, built on `ha-radio-group`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **option**: a box with a radio, a label, an optional description and an optional image.
2. **image**: optional, with a dark mode version and an option to flip it in right-to-left languages.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Columns: up to a maximum, three by default.
- `variant.2` Horizontal: with one column, the image sits beside the text.
- `variant.3` Stacked image: with one column, the image fills the width below the text.

**States** `[review]`

- `state.1` Selected: the box gets a primary tint.
- `state.2` Disabled: the whole select box or one option. The content is dimmed.
- `state.3` Hover: the box gets a light tint.

**Behaviour** `[review]`

- `behaviour.1` Fires `value-changed` when another option is picked, not when disabled.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Each radio is labelled by the option label and described by its description.
- `accessibility.2` Images have an empty alt text.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-radio-group` with `ha-radio-option` elements in labels.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
