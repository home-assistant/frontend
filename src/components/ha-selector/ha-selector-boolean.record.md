---
component: Boolean selector
element: ha-selector-boolean
code:
  - src/components/ha-selector/ha-selector-boolean.ts
figma: "[open]"
related:
  - src/components/ha-switch.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Boolean selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-switch` as a full-width row.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: primary text on the start side.
2. **helper**: optional secondary text below the label.
3. **switch**: the control, at the end of the row.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Off when there is no value, unless the placeholder is `true`.
- `state.2` Disabled is passed to the switch.

**Behaviour** `[review]`

- `behaviour.1` A change fires only when the checked state differs from the value.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Label and helper are slotted into the switch, so both are part of its label.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `boolean` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-switch` and restyles its parts into a row. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                   | Reason                                                                                     | By           |
| ------------- | -------------------------- | ------------------------------------------------------------------------------------------ | ------------ |
| before record | The switch row is reversed | The switch renders its control before the label, and the label must stay on the start side | code comment |
