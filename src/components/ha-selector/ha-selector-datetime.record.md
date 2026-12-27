---
component: Date and time selector
element: ha-selector-datetime
code:
  - src/components/ha-selector/ha-selector-datetime.ts
figma: "[open]"
related:
  - src/components/ha-date-input.record.md
  - src/components/ha-time-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Date and time selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Combines `ha-date-input` and `ha-time-input`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **date**: date input with the label.
2. **time**: time input with seconds.
3. **helper**: optional helper text below both.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled and required are passed to both inputs.

**Behaviour** `[review]`

- `behaviour.1` The value is split on a space into date and time. Without a time, the time input shows midnight.
- `behaviour.2` A change fires only when both inputs have a value.
- `behaviour.3` Validity needs both inputs to be valid.

**Content** `[review]`

- `content.1` The two inputs wrap to two rows when there is no room.

**Accessibility** `[review]`

- `accessibility.1` Only the date input gets the label.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `datetime` selector type.
- `integration.2` Reads the locale from context.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders the two inputs side by side. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                           | Reason                                                                                                            | By           |
| ------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The inputs align by their top edge | The date input reserves space below for its hint and the time input doesn't, so this keeps their underlines level | code comment |
| before record | The row wraps                      | Narrow screens have no room for both inputs on one row                                                            | code comment |
