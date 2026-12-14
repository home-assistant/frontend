---
component: Statistics picker
element: ha-statistics-picker
code:
  - src/components/entity/ha-statistics-picker.ts
figma: "[open]"
related:
  - src/components/entity/ha-statistic-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Statistics picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Picks several statistics with a stack of `ha-statistic-picker` fields.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the list.
2. **picked statistics**: one `ha-statistic-picker` for each picked statistic.
3. **add field**: an empty `ha-statistic-picker` at the end.

### Statements

**Function** `[review]`

- `function.1` Picks a list of statistics. Each picked statistic can be changed or cleared in its own field.

**Variants** `[review]`

- `variant.1` Ignore restrictions on first statistic: while one or no statistic is picked, the picked field drops the type, unit and class filters. The add field keeps them.
- `variant.2` Can edit: picked fields show an edit button.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Every field leaves out statistics that are already picked.
- `behaviour.2` Changing a picked statistic to one that is already in the list removes it instead.
- `behaviour.3` The edit button fires an edit detail event with the row index.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the label is a `label` element that isn't linked to any field.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-statistic-picker` fields. No custom properties of its own.
- Mismatch: the list of statistic IDs is typed as strings here, but `ha-statistic-picker` expects statistic metadata objects.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
