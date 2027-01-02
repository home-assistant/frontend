---
component: Select selector
element: ha-selector-select
code:
  - src/components/ha-selector/ha-selector-select.ts
figma: "[open]"
related:
  - src/components/ha-select.record.md
  - src/components/ha-select-box.record.md
  - src/components/ha-generic-picker.record.md
  - src/components/radio/ha-radio-group.record.md
  - src/components/ha-checkbox.record.md
  - src/components/chips/ha-input-chip.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Select selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders one of several controls, depending on mode and options.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Mode: `list` (default with fewer than six options), `dropdown` (default otherwise), `box`.
- `variant.2` Box: a select box with a label above. Single only, without custom values or reordering.
- `variant.3` List: radio buttons, or checkboxes for multiple.
- `variant.4` Multiple dropdown: chips in a picker with an add button. Chips can be reordered when the selector asks for it.
- `variant.5` Custom value: a picker that accepts typed values.
- `variant.6` Dropdown: `ha-select`, clearable. With many options it becomes a searchable picker.

**States** `[review]`

- `state.1` Changes are ignored while disabled.
- `state.2` While disabled and without a value, the default from `placeholder` is shown. An editable field never shows a default that isn't saved.

**Behaviour** `[review]`

- `behaviour.1` Options can be plain values or objects with a label.
- `behaviour.2` Labels and descriptions are translated through the selector's translation key.
- `behaviour.3` Options are sorted by label in the user's language when the selector asks for it.
- `behaviour.4` Clearing the select fires no value.
- `behaviour.5` Mismatch: the filter for picker items never drops disabled options, and the items carry no disabled flag, so disabled options can be picked in the custom value and multiple pickers.
- `behaviour.6` The custom value picker shows the option's label for a picked value, and a typed value as it was typed.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` In the multiple picker the chip set is named by the label.
- `accessibility.2` Mismatch: in box mode and in the checkbox list, the label is plain text and isn't linked to the options.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `select` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that chooses between `ha-select-box`, `ha-radio-group`, `ha-checkbox`, `ha-generic-picker` with chips, and `ha-select`. It exports helpers for picker option IDs. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                              | Reason                                                                               | By           |
| ------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------ |
| before record | Every picker option ID gets a prefix                                  | An empty value gets a non-empty ID, and no value can collide with another value's ID | code comment |
| before record | A pick from the searchable picker is looked up in the current options | The open list can be older than the options                                          | code comment |
