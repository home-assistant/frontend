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
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Form grid

## 1. Requirements

### Purpose

`[review]`

A grid puts fields of a form next to each other.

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
- `behaviour.3` On a small screen, a grid stacks its fields.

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

`[review]`

**When to use**

- Short fields that belong together, like a minimum and a maximum.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                     | By                |
| ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [Form](https://contributors.home-assistant.io/design/components/form/), contributors site commit `270b5a8` | contributors site |
