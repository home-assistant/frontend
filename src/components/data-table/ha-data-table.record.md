---
component: Data table
element: ha-data-table
code:
  - src/components/data-table/ha-data-table.ts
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

# Data table

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A virtualised table with sorting, filtering, grouping and row selection. It keeps the MDC data table class names for its styles.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: slot above the table. By default a search field when filtering is on.
2. **header row**: column headings, with a select all checkbox when rows are selectable. Can be replaced through a slot.
3. **load error row**: an error alert with a retry button.
4. **rows**: virtualised with `lit-virtualizer`.
5. **group headers**: a collapse button, the group name and optional group actions.
6. **sticky group header**: a copy of the current group header pinned at the top while scrolling, unless that group is collapsed.
7. **skeleton rows**: shown while loading.
8. **empty row**: a message when there is no data or nothing matches.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Narrow: only the main column and columns marked for narrow show. The main cell lists the other values under its value.
- `variant.2` Auto height: the table is as tall as its rows, without the inner scroller or the sticky group header.
- `variant.3` Column types: numeric, icon, icon button, overflow menu and overflow.
- `variant.4` `[open]` Flexible row height: rows grow to fit their content, from the normal row height up, and cells sit at the top of the row. Group headers keep their normal height. Off by default, so rows keep one height. Has no effect with auto height, whose table height comes from a fixed row height. For tables whose cells can hold several lines, such as the States tool's attributes.
- `variant.5` `[open]` Wrapping column: with flexible row height, a column marked to wrap shows its text over several lines instead of cutting it off. Off by default.

**States** `[review]`

- `state.1` Loading: skeleton rows fill the view.
- `state.2` Load error: an error row with retry.
- `state.3` Empty: a no data or no match message.
- `state.4` Selected rows are marked and carry `aria-selected`. Rows that can't be selected have a disabled checkbox.
- `state.5` Clickable: the main value is a button and rows react to clicks.
- `state.6` Collapsed groups hide their rows.
- `state.7` `[open]` Current row: the row whose id is `activeRowId` has a primary outline, like the automation editor's row in its sidebar, and carries `aria-current`. None by default. For pages that show a row beside the table, such as the States tool's sidebar.

**Behaviour** `[review]`

- `behaviour.1` Clicking a sortable heading sorts ascending, then switches the direction.
- `behaviour.2` Sorting and filtering run in a web worker. Search input is debounced.
- `behaviour.3` Shift+click on a checkbox selects a range.
- `behaviour.4` Checked rows that disappear or can no longer be selected are unchecked.
- `behaviour.5` Clicks on checkboxes, buttons and chips in a row don't fire the row click.
- `behaviour.6` Toggling a group keeps its header in view.
- `behaviour.7` Cells cut off by their width get a title with the full text on hover or focus.
- `behaviour.8` Columns can be reordered and hidden. The scroll position is restored.
- `behaviour.9` Collapsed groups don't get a sticky group header.

**Content** `[review]`

- `content.1` Texts are localised.
- `content.2` Without localisation, the error, retry, loading, empty, expand, collapse and ungrouped texts fall back to hard-coded English. This is on purpose, see the decision log.

**Accessibility** `[review]`

- `accessibility.1` Uses table, row, column header, row header and cell roles, with a row count and row indexes.
- `accessibility.2` Sorted columns carry `aria-sort`. Sortable headings contain a button.
- `accessibility.3` Row checkboxes have a localised name with the row's main value.
- `accessibility.4` The scroller is focusable when the table scrolls inside itself.
- `accessibility.5` After a mouse click on a heading, focus moves to the scroller. A keyboard click keeps focus on the sort button.
- `accessibility.6` The sticky copy of a group header hides its button and name from assistive technology, and its button is inert.
- `accessibility.7` Focused rows stay clear of the sticky group header.
- `accessibility.8` A page can return focus to a clickable row with `focusRow`, without scrolling. When the row isn't rendered, focus goes to the scroller.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with `lit-virtualizer`. Sorting and filtering run in `sort-filter-worker.ts`.
- Rows have one height from `--data-table-row-height`. `flexible-row-height` lets them grow instead; `lit-virtualizer` already measures each row, so scrolling needs nothing more.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                             | Reason                                                                                                                                                                                                                          | By           |
| ------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | A restored search applies before the first filter pass               | So the unfiltered rows are never shown                                                                                                                                                                                          | code comment |
| before record | Group headers are keyed by their group                               | So they keep their actions' state when the data changes                                                                                                                                                                         | code comment |
| before record | The sticky group header is an overlay copy                           | The virtualiser positions rows absolutely, so CSS sticky can't be used. The overlay doesn't move with the scroll, which would lag behind the rows                                                                               | code comment |
| before record | The sticky copy handles clicks on its whole row                      | Its cell shifts with horizontal scrolling                                                                                                                                                                                       | code comment |
| before record | In narrow mode the grouped value isn't repeated under the main value | It already shows in the sticky group header, which auto height tables don't have                                                                                                                                                | code comment |
| before record | Only the checkbox input's click is handled, except in range select   | The checkbox label sends a synthetic click to the input, and Firefox fires no input click in range select                                                                                                                       | code comment |
| before record | A keyboard click on a heading keeps focus on the sort button         | A keyboard click has no click detail                                                                                                                                                                                            | code comment |
| before record | A toggled group's header is scrolled to the very top directly        | scrollIntoView would leave room for the sticky header                                                                                                                                                                           | code comment |
| before record | A header less than a pixel below the top counts as reached           | Rows can sit at fractional positions                                                                                                                                                                                            | code comment |
| 2026-11-17    | A collapsed group's header isn't pinned                              | A collapsed group has no rows to keep in context, so the copy would only cover the next group's header                                                                                                                          | PR #55985    |
| 2026-12-16    | English fallback when a translation is missing, on purpose           | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten  |
