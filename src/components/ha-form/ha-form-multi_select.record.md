---
component: Form multi-select field
element: ha-form-multi_select
code:
  - src/components/ha-form/ha-form-multi_select.ts
figma: "[open]"
related:
  - src/components/ha-checkbox.record.md
  - src/components/ha-dropdown.record.md
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form multi-select field

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders checkboxes or a dropdown. The field `ha-form` renders for a `multi_select` schema.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: plain text above the checkboxes, in checkbox mode.
2. **checkbox**: one `ha-checkbox` for each option, in checkbox mode.
3. **field**: an `ha-picker-field` that lists the selected labels, in dropdown mode.
4. **menu**: an `ha-dropdown` with one checkbox item for each option, in dropdown mode.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Checkboxes: with fewer than 6 options.
- `variant.2` Dropdown: with 6 or more options.

**States** `[review]`

- `state.1` Disabled: the dropdown doesn't open.
- `state.2` Required: valid only when at least one option is selected.

**Behaviour** `[review]`

- `behaviour.1` The dropdown stays open while options are toggled.
- `behaviour.2` Space or Enter opens the dropdown.
- `behaviour.3` The menu takes the width of the field.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` In checkbox mode, the label is plain text, not a group label for the checkboxes.
- `accessibility.2` Mismatch: `ha-dropdown` gets `tabindex="0"` and the picker field inside it has its own button, so there can be two tab stops.

**Integration** `[review]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-checkbox` items, or `ha-dropdown` with `ha-picker-field` and `ha-dropdown-item`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision           | Reason                                                                       | By             |
| ---------- | ------------------ | ---------------------------------------------------------------------------- | -------------- |
| 2026-12-15 | Dead style removed | The styles for an `ha-icon-button` and an `opened` attribute matched nothing | matthiasdebaat |
