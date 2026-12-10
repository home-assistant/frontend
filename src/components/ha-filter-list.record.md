---
component: Filter list
element: ha-filter-list
code:
  - src/components/ha-filter-list.ts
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

# Filter list

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

The content of a list filter in the filter pane: a search box and a multi-select list of options. The filters around it keep their header, badge, clear button and events.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **search**: an outlined `ha-input-search`.
2. **helper**: the search's hint, a line of text under it, only with `allow-patterns`.
3. **match option**: a checkbox option for the search text as a pattern, only with `allow-patterns`.
4. **pattern option**: a ticked checkbox option for each picked pattern.
5. **none option**: a checkbox option for the items without a value, only with `none-label`.
6. **item option**: a checkbox option for each item.

### Statements

**Function** `[review]`

- `function.1` Lists the given items as checkbox options and reports each tick or untick as a `filter-list-value-changed` event with the new list filter value.

**Variants** `[review]`

- `variants.1` The list is virtualized with `virtualized`, for lists with many items.

**States** `[review]`

- `state.1` The search only shows with more items than `FILTER_SEARCH_MIN_OPTIONS`, while it has text, or always with `allow-patterns`, where it is the only way to type a pattern.
- `state.2` The match option only shows while the search has text that is not a picked pattern.

**Behaviour** `[review]`

- `behaviour.1` The search matches an item's label, secondary text and keywords, ignoring case. It doesn't match the value, which can be an ID nobody reads, like a device's; a filter whose values are readable adds them to the keywords. With `allow-patterns`, the search matches each of those texts on its own, as a picked pattern does, so the list shows what the match option would match.
- `behaviour.2` The none option shows only when its label matches the search.
- `behaviour.3` The down arrow key in the search moves focus into the list. When a focused match or pattern row goes away on a tick or untick, focus moves to the new pattern's row, or else to the row that takes its place.
- `behaviour.4` Ticking the match option adds the trimmed search text to the value's patterns and clears the search.
- `behaviour.5` The search text is the `search` property, reported as `filter-list-search-changed`, so a filter can keep it while the list is removed on collapse.

**Content** `[review]`

- `content.1` An item can bring its own icon, headline and supporting text, which are rendered as given.

**Accessibility** `[review]`

- `accessibility.1` The list takes `label` as its accessible name.
- `accessibility.2` The helper is the search's hint, so a screen reader reads it as the search's description.

**Integration** `[review]`

- `integration.1` Sorting, and the value shape a page sees, stay with the filter that uses it.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-list-selectable`, or `ha-list-selectable-virtualized` with `virtualized`, from one list of rows. It reads translations from context.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
