---
component: Base time input
element: ha-base-time-input
code:
  - src/components/ha-base-time-input.ts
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

# Base time input

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` with number fields for a time or a duration. `ha-time-input` and `ha-duration-input` render it.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the fields, with a required marker.
2. **sign**: optional plus or minus menu.
3. **fields**: days, hours, minutes, seconds and milliseconds, as `ha-input` number fields.
4. **separators**: a colon between fields.
5. **AM/PM**: an `ha-select` in 12-hour format.
6. **clear button**: optional `ha-icon-button`.
7. **helper**: optional helper text.

### Statements

**Function** `[review]`

- `function.1` Edits hours and minutes, with optional days, seconds, milliseconds and sign.

**Variants** `[review]`

- `variant.1` Format: 12-hour (default) or 24-hour.
- `variant.2` Placeholder labels: field labels show as placeholders.
- `variant.3` No hours limit: hours have no maximum.

**States** `[review]`

- `state.1` Disabled: all fields and the sign menu are disabled.
- `state.2` Clearable: shows a clear button when not required and not disabled.
- `state.3` The sign button has hover, disabled and focus-visible styles.

**Behaviour** `[review]`

- `behaviour.1` Focusing a field selects its content.
- `behaviour.2` Hours are capped at 12 in 12-hour format and 23 in 24-hour format.
- `behaviour.3` Minutes and seconds show two digits, milliseconds three.
- `behaviour.4` Clearing fires a change with no value.
- `behaviour.5` Typing a colon moves focus to the next field. In the last field, a colon does nothing.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The fields are a group named by the label, or by the accessible label when there is no visible label.
- `accessibility.2` Focus is delegated to the first field.
- `accessibility.3` Mismatch: the clear button's label is the English "clear".
- `accessibility.4` Mismatch: the sign button's accessible name is only "+" or "-".
- `accessibility.5` Mismatch: the AM/PM select has no label, and its options are the English "AM" and "PM".

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-input`, `ha-dropdown`, `ha-select` and `ha-icon-button`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
