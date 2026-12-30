---
component: Sortable
element: ha-sortable
code:
  - src/components/ha-sortable.ts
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

# Sortable

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that adds SortableJS drag and drop to its first child. It renders no UI of its own.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Makes the children of its first child reorderable by dragging, and lets items move between lists in the same group.
- `function.2` It only reports moves, additions and removals. The owner applies the new order.

**Variants** `[review]`

- `variant.1` No style: leaves out the built-in ghost and drag styles.
- `variant.2` Rollback (default on): the dragged element is put back where it was after the drop, so the owner can render the new order.

**States** `[review]`

- `state.1` Disabled: the SortableJS instance is destroyed.

**Behaviour** `[review]`

- `behaviour.1` Auto-scrolls while dragging near an edge.
- `behaviour.2` Items can be limited to a selector, dragged only by a handle, or excluded with a filter.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Reordering only works with a pointer. The component has no keyboard alternative.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders into the light DOM and loads SortableJS on demand. Its styles are a `<style>` element in the light DOM.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                             | Reason                                                                                                                                                                                                                                                                                                                                                                                                                                                           | By             |
| ------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | Destroying the sortable on disconnect waits a moment | When a sortable with sortable children is dragged, it is connected again right after being disconnected                                                                                                                                                                                                                                                                                                                                                          | code comment   |
| before record | The auto-scroll fallback is forced                   | It works better than the native one                                                                                                                                                                                                                                                                                                                                                                                                                              | code comment   |
| 2026-12-08    | Drag handles in sortable lists kept as is for now    | Hiding the handles from assistive technology could break reordering for people who use them now: keyboard users in `ha-items-display-editor`, where the handle takes focus, and possibly screen reader users on touch devices, which we haven't verified. The real fix is a way to reorder without dragging, designed in [ux-design#131](https://github.com/OpenHomeFoundation/ux-design/issues/131). [More](#drag-handles-in-sortable-lists-kept-as-is-for-now) | matthiasdebaat |

### Drag handles in sortable lists kept as is for now

- **Considered:** hiding it from assistive technology; Move up and Move down in a menu per row; visible up and down buttons; picking an item up with the keyboard; the keyboard reordering `ha-items-display-editor` already has (Alt+Up and Alt+Down, or picking an item up with Enter or Space), as a shared pattern.
- **Gave up:** keyboard and screen reader users can't reorder four of these lists: `ha-favorites-editor`, `ha-entities-picker`, `ha-areas-picker` and `ha-areas-floors-display-editor`. `ha-items-display-editor` already supports keyboard reordering, but its drag handle takes focus and has no accessible name.
- **Reopen when:** [ux-design#131](https://github.com/OpenHomeFoundation/ux-design/issues/131) is built.
