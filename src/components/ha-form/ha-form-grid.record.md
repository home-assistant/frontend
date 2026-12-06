---
component: Form grid
element: ha-form-grid
code:
  - src/components/ha-form/ha-form-grid.ts
figma: "[open]"
related:
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form grid

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The field `ha-form` renders for a `grid` schema.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **cell**: one nested `ha-form` for each visible field.

### Statements

**Function** `[review]`

- `function.1` Lays out its fields in columns.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Fields hidden by schema conditions are left out.
- `behaviour.2` Validity is checked on every cell, and fails if any cell fails.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Columns fit as many as there is room for, with a minimum column width that the schema can set.
- `integration.2` The number of columns can be fixed from outside with a custom property.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders one `ha-form` per field in a CSS grid and delegates focus.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
