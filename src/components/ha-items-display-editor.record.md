---
component: Items display editor
element: ha-items-display-editor
code:
  - src/components/ha-items-display-editor.ts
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

# Items display editor

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A list to reorder items and to hide or show them.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **row**: an `ha-list-item-button` with the headline and optional supporting text.
2. **icon**: optional icon at the start of the row.
3. **navigation chevron**: optional, with a separator, at the end of the row.
4. **actions**: optional caller content at the end of the row.
5. **visibility button**: an `ha-icon-button` with an eye icon.
6. **drag handle**: an icon at the end of a sortable row.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Hidden: the row is greyed out, moves below the visible rows and can't be sorted.
- `state.2` Sorting disabled: the row has no drag handle and stays at the top.
- `state.3` Hiding disabled: the visibility button is left out for a visible row, and disabled for a hidden one.
- `state.4` Picked up with the keyboard: the row is highlighted.

**Behaviour** `[review]`

- `behaviour.1` Visible rows can be dragged by the handle to reorder them.
- `behaviour.2` Alt with the up or down arrow moves the focused row.
- `behaviour.3` Enter or Space picks a row up. The arrow keys then move it. Escape, Enter or Space drops it. With the navigation button, only Space picks a row up from the row itself.
- `behaviour.4` With the navigation button, clicking a row asks the page to navigate to that item.
- `behaviour.5` Icons only show when the editor is wide enough.
- `behaviour.6` After hiding or showing with the keyboard, focus returns to the visibility button.

**Content** `[review]`

- `content.1` The visibility button label is localised and includes the item label.

**Accessibility** `[review]`

- `accessibility.1` Mismatch: with the navigation button, the drag handle can get focus, but it is icon only and has no accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-sortable` around `ha-list-base` with `ha-list-item-button` rows. A resize controller decides whether to show icons.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                       | Reason                                                                                                                                                                                                                                                           | By             |
| ------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | Focus returns to the button after a keyboard toggle, once the parent passes the new value back | Hiding or showing moves the row, which can drop focus                                                                                                                                                                                                            | code comment   |
| before record | The drag handle sits above the row's hit area                                                  | So dragging can start                                                                                                                                                                                                                                            | code comment   |
| 2026-12-08    | Drag handle kept as is for now                                                                 | Hiding it could break current flows. The real fix is a way to reorder without dragging, designed in [ux-design#131](https://github.com/OpenHomeFoundation/ux-design/issues/131). [More](ha-sortable.record.md#drag-handles-in-sortable-lists-kept-as-is-for-now) | matthiasdebaat |
