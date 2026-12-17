---
component: Favourites editor
element: ha-favorites-editor
code:
  - src/components/entity/ha-favorites-editor.ts
figma: "[open]"
related:
  - src/components/entity/ha-favorite-entity-list-item.record.md
  - src/components/entity/ha-entity-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Favourites editor

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. An ordered list of favourite entities with an add button.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text at the top.
2. **helper**: optional text below the label.
3. **list**: a sortable list of `ha-favorite-entity-list-item` rows, each with a drag handle.
4. **add button**: an `ha-entity-picker` shown as an add button.

### Statements

**Function** `[review]`

- `function.1` Adds, removes and reorders favourite entities.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The add button leaves out entities that are already favourites.
- `behaviour.2` Rows can be dragged by their handle to change the order.
- `behaviour.3` It only fires the new list. It doesn't change its own list until the parent passes it back.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Reordering only works by dragging the handle. There is no keyboard way to reorder.
- `accessibility.2` Mismatch: the drag handle is an icon with no accessible name.
- `accessibility.3` The label and helper are paragraphs, not linked to any control.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-sortable`, `ha-favorite-entity-list-item` and `ha-entity-picker`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                       | Reason                                                                                                                                                                                                                                                              | By             |
| ---------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 2026-12-08 | Drag handle kept as is for now | Hiding it could break current flows. The real fix is a way to reorder without dragging, designed in [ux-design#131](https://github.com/OpenHomeFoundation/ux-design/issues/131). [More](../ha-sortable.record.md#drag-handles-in-sortable-lists-kept-as-is-for-now) | matthiasdebaat |
