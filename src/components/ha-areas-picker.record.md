---
component: Areas picker
element: ha-areas-picker
code:
  - src/components/ha-areas-picker.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Areas picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders one `ha-area-picker` per picked area and one more to add an area.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **picked areas**: an `ha-area-picker` for each area in the value.
2. **drag handle**: an icon next to each picked area, when reordering is on.
3. **add picker**: an `ha-area-picker` that leaves out the picked areas.

### Statements

**Function** `[review]`

- `function.1` Picks a list of areas, with the same filters as `ha-area-picker`.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Required only applies to the add picker, while no area is picked.
- `state.2` Reorder: shows drag handles. Off by default, and off while disabled.

**Behaviour** `[review]`

- `behaviour.1` Clearing a picked area removes it.
- `behaviour.2` Changing a picked area to one that is already in the list removes it.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the drag handle is an icon with no accessible name, and areas can only be reordered by dragging.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-sortable`, `ha-area-picker` and `ha-svg-icon`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                       | Reason                                                                                                                                                                                                                                                           | By             |
| ---------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 2026-12-08 | Drag handle kept as is for now | Hiding it could break current flows. The real fix is a way to reorder without dragging, designed in [ux-design#131](https://github.com/OpenHomeFoundation/ux-design/issues/131). [More](ha-sortable.record.md#drag-handles-in-sortable-lists-kept-as-is-for-now) | matthiasdebaat |
