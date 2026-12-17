---
component: Date input
element: ha-date-input
code:
  - src/components/ha-date-input.ts
figma: "[open]"
related:
  - src/components/input/ha-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Date input

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-input`. Opens the date picker dialog.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: a read-only `ha-input` with the formatted date.
2. **icon**: a calendar icon at the end.

### Statements

**Function** `[review]`

- `function.1` Shows a date and opens a date picker dialog to change it.

**Variants** `[review]`

- `variant.1` Can clear: the dialog offers clearing, and Backspace or Delete clears the value.

**States** `[review]`

- `state.1` Disabled: the dialog does not open.

**Behaviour** `[review]`

- `behaviour.1` A click, Space or Enter opens the dialog.
- `behaviour.2` The earliest date defaults to 1 January 1970.
- `behaviour.3` The dialog uses the user's first weekday.

**Content** `[review]`

- `content.1` The date is formatted for the user's locale.
- `content.2` `[review]` The label stays on one line and ellipsizes before the icon when it is wider than the field.

**Accessibility** `[review]`

- `accessibility.1` An accessible label can name the field when it has no visible label.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-input` and opens `ha-dialog-date-picker` through the show-dialog event. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
