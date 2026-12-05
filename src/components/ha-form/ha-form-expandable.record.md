---
component: Form expandable section
element: ha-form-expandable
code:
  - src/components/ha-form/ha-form-expandable.ts
figma: "[open]"
related:
  - src/components/ha-expansion-panel.record.md
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form expandable section

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders an `ha-expansion-panel` with a nested `ha-form`. The field `ha-form` renders for an `expandable` schema.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **panel**: an outlined `ha-expansion-panel`.
2. **icon**: optional leading icon, from an icon name or a path.
3. **header**: the schema title, or the computed label.
4. **description**: optional text above the fields, from the computed helper.
5. **fields**: a nested `ha-form` with the section's schema.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Expanded or collapsed at the start, from the schema.
- `state.2` Disabled is passed to the nested form.

**Behaviour** `[review]`

- `behaviour.1` Labels and helpers for nested fields are computed with the section's name added to the path.
- `behaviour.2` Validity is checked on the nested form.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The header has the heading role. Its level comes from the schema, and is 3 by default.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-expansion-panel` and `ha-form`. It sets the panel's content padding and corner radius. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
