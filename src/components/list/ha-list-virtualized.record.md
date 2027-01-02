---
component: Virtualized list
element: ha-list-virtualized
code:
  - src/components/list/ha-list-virtualized.ts
figma: "[open]"
related:
  - src/components/list/ha-list-base.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Virtualized list

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-list-base`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **scroller**: a `lit-virtualizer` that renders only the rows in view.

### Statements

**Function** `[review]`

- `function.1` Renders rows from data, and only the ones in view.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Renders nothing until the virtualizer code has loaded.

**Behaviour** `[review]`

- `behaviour.1` Rows come from data and a row renderer, not from registered children. Focusability comes from each row's data.
- `behaviour.2` A pinned row is scrolled into view on first render, until the user scrolls.
- `behaviour.3` The tab stop is always a row in view.
- `behaviour.4` Moving to a row out of view scrolls it in and then focuses it.
- `behaviour.5` Page up and down move by the number of rendered rows.
- `behaviour.6` When the rows change, the active row is kept while the list has focus. Otherwise the first focusable row becomes active.
- `behaviour.7` Fires `ha-list-visibility-changed` when the visible range changes.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Each rendered row gets its position and the total count, because only some rows are in the DOM.

**Integration** `[review]`

- `integration.1` The host fills its container, also in a flex layout, and rows take the full width.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaListBase` and renders a lazily loaded `lit-virtualizer`.
- Rows that are list items get their tab order through `setRovingTabIndex()`. Other rows get `tabindex` directly.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                | Reason                                                                                          | By           |
| ------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------ |
| before record | Each rendered row gets its position and the total       | Only a slice of the rows is in the DOM at any time                                              | code comment |
| before record | The tab stop is the active row only while it is visible | So Tab never lands on a row out of view                                                         | code comment |
| before record | A failed layout wait is ignored                         | The virtualizer can be removed before it finishes, like when a picker closes right after a pick | code comment |
| before record | The key function accepts missing rows                   | The virtualizer can render its last range again before it lays out fewer rows                   | code comment |
| before record | The host is a flex column                               | So the list also gets a height when a flex container sizes it                                   | code comment |
| before record | Rows are full width                                     | The virtualizer positions them absolutely, so they would shrink to their content                | code comment |
