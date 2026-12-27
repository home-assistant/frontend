---
component: Unit of measurement picker
element: ha-unit-of-measurement-picker
code:
  - src/components/ha-unit-of-measurement-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Unit of measurement picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`. Picks a unit of measurement.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Without a list of allowed units, offers every sensor unit and allows a custom unit.
- `function.2` With a list, only those units can be picked.

**Variants**

`[open]`

**States** `[review]`

- `state.1` When no unit can be picked, the picker is disabled and says so in the helper text.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Units are sorted alphabetically.
- `content.2` The no-match text falls back to hard-coded English when no localisation context is available. This is on purpose, see the decision log.

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                   | Reason                                                                                                                                                                                                                          | By           |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | "No unit" is not an item in the list                       | It is an empty field, which the clear button already gives and which `ha-form` leaves out                                                                                                                                       | code comment |
| 2026-12-16    | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten  |
