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
2. **helper**: optional helper text below the cells.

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

- `content.1` When the form gives the grid a helper text, it shows below all cells, across the full width.
- `content.2` The helper text looks like the helper text of other form fields.
- `content.3` The helper text sits further from the cells than a field's own helper sits from its field.
- `content.4` Without a helper text, nothing shows and no space is kept.

**Accessibility**

- `accessibility.1` With a helper text, the cells form a group that the helper text describes, so a screen reader reads it when focus enters the fields.
- `accessibility.2` The group is named from the label the form gives the grid. Without a label, the group has no name.

**Integration** `[review]`

- `integration.1` Columns fit as many as there is room for, with a minimum column width that the schema can set.
- `integration.2` The number of columns can be fixed from outside with a custom property.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders one `ha-form` per field in a CSS grid and delegates focus. The helper text uses `ha-input-helper-text` below the grid. With a helper text, the grid wrapper gets `role="group"`, an `aria-label` from the label, and `aria-describedby` pointing to the helper text, which is in the same shadow root.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- Short fields that belong together, like a minimum and a maximum.

## 5. Decision log

| Date          | Decision                                                                                        | Reason                                                                                                                                                                                                                                                                                          | By                |
| ------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site                                                             | [Form](https://contributors.home-assistant.io/design/components/form/), contributors site commit `270b5a8`                                                                                                                                                                                      | contributors site |
| 2026-12-28    | One helper text below the cells, for the whole group                                            | It explains how the fields work together in one place. It may later move into the info pattern explored in [ux-design#141](https://github.com/OpenHomeFoundation/ux-design/discussions/141). Decided in [#57222](https://github.com/home-assistant/frontend/pull/57222#issuecomment-8150405039) | mbb365            |
| 2026-12-28    | With a helper text, the cells are a group named from the label and described by the helper text | Screen reader users hear the helper text when they tab into the fields. Decided in [#57222](https://github.com/home-assistant/frontend/pull/57222#issuecomment-8150405039)                                                                                                                      | mbb365            |
