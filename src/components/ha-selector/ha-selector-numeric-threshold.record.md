---
component: Numeric threshold selector
element: ha-selector-numeric_threshold
code:
  - src/components/ha-selector/ha-selector-numeric-threshold.ts
figma: "[open]"
related:
  - src/components/ha-selector/ha-selector.record.md
  - src/components/ha-select.record.md
  - src/components/ha-button-toggle-group.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Numeric threshold selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Combines a threshold type select with value rows that use `ha-selector`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional, with an asterisk when required.
2. **type**: select with an icon per threshold type.
3. **value row**: a row label, a number or entity toggle, a nested selector and an optional unit select.
4. **helper**: optional helper text below.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Mode: `crossed` (default), `changed`, `is`.
- `variant.2` Type: above, below, between, outside. `changed` mode adds any, its default.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Without a value, the default type for the mode is fired.
- `behaviour.2` Above and below show one value row; between and outside show from and to rows. Any shows none.
- `behaviour.3` Switching type keeps the values that still fit.
- `behaviour.4` Each value is a number or an entity. Entities are filtered to the selector's units.
- `behaviour.5` With more than one unit, a unit select shows next to a number. With one, the unit shows in the number field.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the row labels are plain text and the nested selectors get no label, so the value fields have no accessible name.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `numeric_threshold` selector type.
- `integration.2` Renders `ha-selector` for the number and entity fields.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-select`, `ha-button-toggle-group` and nested `ha-selector` elements. It exports the value types. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
