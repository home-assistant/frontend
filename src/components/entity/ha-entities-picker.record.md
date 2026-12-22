---
component: Entities picker
element: ha-entities-picker
code:
  - src/components/entity/ha-entities-picker.ts
figma: "[open]"
related:
  - src/components/entity/ha-entity-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entities picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Picks several entities with a stack of `ha-entity-picker` fields.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the list.
2. **picked entities**: one `ha-entity-picker` for each picked entity, in a sortable list.
3. **drag handle**: shown next to each picked entity when reordering is on.
4. **add field**: an `ha-entity-picker` at the end, shown as an add button once an entity is picked.

### Statements

**Function** `[review]`

- `function.1` Picks a list of entities. Each picked entity can be changed or cleared in its own field.

**Variants** `[review]`

- `variant.1` Reorder: picked entities can be dragged by their handle to change the order.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The add field leaves out entities that are already picked.
- `behaviour.2` Changing a picked entity to one that is already in the list removes it instead.
- `behaviour.3` Values that aren't valid entity IDs are ignored.
- `behaviour.4` Required only applies to the add field, and only while no entity is picked.

**Content** `[review]`

- `content.1` The include domains filter is a list of domains.

**Accessibility** `[review]`

- `accessibility.1` Reordering only works by dragging the handle. There is no keyboard way to reorder.
- `accessibility.2` Mismatch: the label is a `label` element that isn't linked to any field.
- `accessibility.3` Mismatch: the drag handle is an icon with no accessible name.
- `accessibility.4` After an entity is added, focus moves to its new field if focus is still in the add picker or has fallen to the page. Focus already moved elsewhere is left alone.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-entity-picker` fields inside `ha-sortable`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                          | Reason                                                                                                                                                                                                                                                              | By             |
| ---------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 2026-12-05 | JSDoc corrected to match the code | Mismatch fixed in the JSDoc: `content.1` rewritten                                                                                                                                                                                                                  | matthiasdebaat |
| 2026-12-08 | Drag handle kept as is for now    | Hiding it could break current flows. The real fix is a way to reorder without dragging, designed in [ux-design#131](https://github.com/OpenHomeFoundation/ux-design/issues/131). [More](../ha-sortable.record.md#drag-handles-in-sortable-lists-kept-as-is-for-now) | matthiasdebaat |
