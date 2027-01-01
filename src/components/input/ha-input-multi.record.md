---
component: Multi-value input
element: ha-input-multi
code:
  - src/components/input/ha-input-multi.ts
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

# Multi-value input

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders a list of `ha-input` rows with an add button.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **row**: an `ha-input`, a remove button and, when sortable, a drag handle.
2. **add button**: a small filled `ha-button` with a plus icon.
3. **helper**: optional `ha-input-helper-text` below the list.

### Statements

**Function** `[review]`

- `function.1` Edits a list of strings: add, edit, remove and, when sortable, reorder.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: all inputs and buttons are disabled and reordering is off.
- `state.2` With a maximum, the add button is disabled once the list is full.
- `state.3` With a pattern, each row validates on blur.

**Behaviour** `[review]`

- `behaviour.1` Adding a row focuses it.
- `behaviour.2` Enter in a row adds a new row.
- `behaviour.3` Changes are sent on every input, or only on change when set to update on blur.
- `behaviour.4` Rows keep their identity while edited and reordered, so focus stays in the row.

**Content** `[review]`

- `content.1` Each row's label is the label, with its number added when item index is on.
- `content.2` The add button text is the add label, or a localised "Add <label>", or "Add".
- `content.3` The remove and add buttons fall back to the English "Remove" and "Add" when no translations are available. This is on purpose, see the decision log.

**Accessibility** `[review]`

- `accessibility.1` Every remove button has the same name, so it doesn't say which row it removes.
- `accessibility.2` The drag handle is an icon with no name and no keyboard alternative.
- `accessibility.3` Without a label, the inputs have no accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-sortable`, `ha-input`, `ha-icon-button` and `ha-button`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                   | Reason                                                                                                                                                                                                                          | By           |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Row keys are kept in an array next to the values           | The items are plain strings, so a WeakMap can't be used. Keys stay fixed while a row is edited and move with it when reordered                                                                                                  | code comment |
| 2026-12-16    | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten  |
