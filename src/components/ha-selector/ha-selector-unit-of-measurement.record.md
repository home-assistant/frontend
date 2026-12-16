---
component: Unit of measurement selector
element: ha-selector-unit_of_measurement
code:
  - src/components/ha-selector/ha-selector-unit-of-measurement.ts
figma: "[open]"
related:
  - src/components/ha-unit-of-measurement-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Unit of measurement selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-unit-of-measurement-picker`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The units on offer follow the device and state classes in the selector and the filters in the context. Without limits any unit is allowed.
- `behaviour.2` When the context filters change, a unit that is no longer allowed is cleared.
- `behaviour.3` Without a value, the only allowed unit is preselected, also in an optional field.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `unit_of_measurement` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that computes the allowed units and renders `ha-unit-of-measurement-picker` at full width. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                              | Reason                            | By           |
| ------------- | ----------------------------------------------------- | --------------------------------- | ------------ |
| before record | Context filters are compared by value                 | An equal list counts as unchanged | code comment |
| before record | The only unit is preselected in an optional field too | No unit isn't allowed either      | code comment |
