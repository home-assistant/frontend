---
component: Areas and floors display editor
element: ha-areas-floors-display-editor
code:
  - src/components/ha-areas-floors-display-editor.ts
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

# Areas and floors display editor

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders one `ha-expansion-panel` per floor, each with an `ha-items-display-editor` for its areas.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional bold text above the floors.
2. **floor panel**: an outlined expansion panel with the floor icon and name.
3. **drag handle**: an icon in the panel header to reorder floors.
4. **areas**: the order and visibility editor for the areas on that floor.

### Statements

**Function** `[review]`

- `function.1` Sets the order of floors, and the order and visibility of the areas on each floor.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Floors without areas aren't shown.
- `state.2` Floors can only be reordered when there is more than one real floor.
- `state.3` Disabled: floors can't be reordered.

**Behaviour** `[review]`

- `behaviour.1` Areas without a floor are grouped last, under "Areas" when there are no floors, or "Other areas" when there are.
- `behaviour.2` The unassigned group can't be dragged.
- `behaviour.3` Empty order and hidden lists are left out of the value.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the drag handle is an icon with no accessible name, and floors can only be reordered by dragging.

**Integration** `[review]`

- `integration.1` Imports the floor sorting helper and translations of the areas dashboard strategy from `src/panels/lovelace/`, so this component depends on dashboard code.
- `integration.3` Mismatch: `helper` and `required` are declared, but the component doesn't use them. `disabled` isn't passed to the area editors.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-sortable`, `ha-expansion-panel`, `ha-floor-icon` and `ha-items-display-editor`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                     | Reason                                                                                                                                                                                                                                                           | By             |
| ------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | Hidden areas from a changed floor are filtered to that floor | Reordering in one floor's editor returns the hidden areas of every floor, not just that one                                                                                                                                                                      | code comment   |
| 2026-12-08    | Drag handle kept as is for now                               | Hiding it could break current flows. The real fix is a way to reorder without dragging, designed in [ux-design#131](https://github.com/OpenHomeFoundation/ux-design/issues/131). [More](ha-sortable.record.md#drag-handles-in-sortable-lists-kept-as-is-for-now) | matthiasdebaat |
