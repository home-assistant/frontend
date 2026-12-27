---
component: Select
element: ha-select
code:
  - src/components/ha-select.ts
figma: "[open]"
related:
  - src/components/ha-picker-field.record.md
  - src/components/ha-dropdown.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Select

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. An `ha-picker-field` that opens an `ha-dropdown` with the options.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: an `ha-picker-field` that shows the label and the chosen option.
2. **menu**: an `ha-dropdown` with one `ha-dropdown-item` per option, or slotted items.
3. **helper**: optional `ha-input-helper-text` below.

### Statements

**Function** `[review]`

- `function.1` Options can be plain values or objects with a label, second line, icon and disabled state.
- `function.2` Fires `selected` with the new value, and with no value when cleared.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: only the field is rendered, without the menu.
- `state.2` Clearable: shows a clear button, not when required or disabled.
- `state.3` The opened state doesn't change the field's underline.

**Behaviour** `[review]`

- `behaviour.1` The menu is at least as wide as the field.
- `behaviour.2` Picking the current value fires nothing.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The field gets the label, or the host's `aria-label`, as its accessible name.
- `accessibility.2` The helper text isn't linked to the field.

**Integration** `[review]`

- `integration.1` Mismatch: the field gets `compact` and `type` attributes that `ha-picker-field` doesn't declare.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-dropdown` with `ha-picker-field` as its trigger.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                      | Reason                                                                                                                                    | By           |
| ------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The value is turned into a string before looking up its label | So a number value like 0 isn't treated as empty                                                                                           | code comment |
| 2026-12-16    | Dead underline line removed from the opened state             | A leftover from mwc. If an underline is wanted while the list is open, it belongs in `ha-picker-field`, for all pickers. Agreed on Slack. | bramkragten  |
