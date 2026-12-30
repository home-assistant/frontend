---
component: Form section
element: ha-form-section
code:
  - src/components/ha-form/ha-form-section.ts
figma: "[open]"
related:
  - src/components/ha-form/ha-form.record.md
  - src/components/ha-form/ha-form-expandable.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Form section

## 1. Requirements

### Purpose

`[review]`

A section groups fields of a form under a title. Unlike an expandable section, it can't be collapsed.

### Scope

`[review]`

Built on `LitElement`. Renders a title with a nested `ha-form`. The field `ha-form` renders for a `section` schema.

### Out of scope

`[review]`

- Hiding fields until people ask for them.

### Anatomy

`[review]`

1. **title**: the schema title, or the computed label.
2. **description**: optional text between the title and the fields, from the computed helper.
3. **fields**: a nested `ha-form` with the section's schema.

### Statements

**Function** `[review]`

- `function.1` Groups fields under a title.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled is passed to the nested form.

**Behaviour** `[review]`

- `behaviour.1` Labels and helpers for nested fields are computed with the section's name added to the path.
- `behaviour.2` Validity is checked on the nested form.
- `behaviour.3` The title still shows when schema conditions hide all the fields. To hide it too, the section needs its own condition.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The title has the heading role. Its level comes from the schema, and is 3 by default.
- `accessibility.2` Focus is delegated to the fields.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[review]`

- No outline and no indent: the title and the fields line up with the fields outside the section.
- There is more space after a section than between two fields, but none after the last item of the form.

## 3. Implementation

`[review]`

A `LitElement` that renders a title and an `ha-form`. `ha-form` sets the space between its items, and the section adds to it. No custom properties of its own.

## 4. Usage

`[review]`

**When to use**

- A few groups of fields that don't need to be collapsed, like **Display** and **Structure** in the appearance tab of a card editor.

**Use something else**

- Fields that most people don't need: put them in an expandable section (`src/components/ha-form/ha-form-expandable.record.md`), which can start closed.

## 5. Decision log

| Date       | Decision                                                      | Reason                                                                                                                                                                                                                                                                                                                                                                                                           | By                                                              |
| ---------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 2026-12-29 | No outline and no collapse, but keep the title                | Settings that are already under their own tab don't need to be hidden. The boxes also kept the fields from lining up with the other tabs ([boxes](https://github.com/home-assistant/frontend/pull/57179#issuecomment-8181339252), [why](https://github.com/home-assistant/frontend/pull/57179#issuecomment-8187798720), [titles](https://github.com/home-assistant/frontend/pull/57179#issuecomment-8191392120)) | mbb365                                                          |
| 2026-12-30 | Same API as an expandable section, as a `section` schema type | piitaya asked for the same API as expandable and suggested a section type, so card editors need no separate API and the title is translated like other fields ([review](https://github.com/home-assistant/frontend/pull/57332#pullrequestreview-6558824724))                                                                                                                                                     | [#57332](https://github.com/home-assistant/frontend/pull/57332) |
