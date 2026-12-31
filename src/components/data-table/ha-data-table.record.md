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
9. **resize handle** `[open]`: on each resizable column heading's end edge, with resizable columns.
10. **resize guide** `[open]`: a line down through the rows at the edge being resized.
11. **resize menu** `[open]`: opened from a resize handle.
12. **scroll buttons** `[open]`: one over each end of the header row, with scroll edges.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Narrow: only the main column and columns marked for narrow show. The main cell lists the other values under its value.
- `variant.2` Auto height: the table is as tall as its rows, without the inner scroller or the sticky group header.
- `variant.3` Column types: numeric, icon, icon button, overflow menu and overflow.
- `variant.4` `[open]` Flexible row height: rows grow to fit their content, from the normal row height up, and cells sit at the top of the row. Group headers keep their normal height. Off by default, so rows keep one height. Has no effect with auto height, whose table height comes from a fixed row height. For tables whose cells can hold several lines, such as the States tool's attributes.
- `variant.5` `[open]` Wrapping column: with flexible row height, a column marked to wrap shows its text over several lines instead of cutting it off. Off by default.
- `variant.6` `[open]` Resizable columns: each column heading has a handle on its end edge that sets the column's width. Icon, icon button and overflow menu columns, and columns marked not resizable, keep their width. Off by default, and not in narrow mode, where only the main column shows. For tables whose values get cut off, such as the States tool.
- `variant.7` `[open]` Scroll edges: when the columns are wider than the table, its edges fade where columns are out of view, and with a mouse or trackpad a scroll button over each end of the header row scrolls it by most of a view. Off by default, and not in narrow mode.
- `variant.8` `[open]` Pin main column: keeps the columns up to the main one, and the selection checkbox, at the start while the rest scroll past under them. Off by default, and not in narrow mode.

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
- `behaviour.10` `[open]` With resizable columns, a handle's line grows into view when the pointer is over the header row, and always shows on a touch screen.
- `behaviour.11` `[open]` Dragging a handle sets its column's width as the pointer moves, with a line down through the rows showing the edge. Esc puts the width back, and the rest of that press does nothing.
- `behaviour.12` `[open]` Pressing a handle without dragging opens a menu with Wider, Narrower and Fit to content, then a divider, then Reset width and Reset all widths, each with an icon. Pressing the handle again, or anywhere else, closes it. A double click fits the column to its content, its longest line for a column that wraps. Menu and keyboard resizes set the width at once. Content that fits itself to its column, such as labels, keeps the column's width.
- `behaviour.13` `[open]` No column goes narrower than its whole heading, with room for the sort arrow and the handle. Columns without a set width are at least that wide too.
- `behaviour.14` `[open]` A column given a width keeps it, and the other columns share the rest. When they don't fit, the table scrolls sideways.
- `behaviour.15` `[open]` The table reports each width change, so the page can save the widths.
- `behaviour.16` `[open]` Reset all widths clears every column's width at once. A page can do the same with `resetColumnWidths`, such as when the table settings' Restore defaults is pressed.
- `behaviour.17` `[open]` With scroll edges, each scroll button shows only while there's more to scroll its way and the pointer is over the table, or it has focus, fading in and out. Away from the table it stays in the Tab order. Each press scrolls most of a view, smoothly, or at once when motion is reduced. Touch screens swipe, so they get no buttons. While the buttons can show, they and the fades stand in for the sideways scrollbar, which hides where the browser allows hiding one direction only. With no rows, there are no fades or buttons.
- `behaviour.18` `[open]` With pin main column, the columns up to the main one, and the selection checkbox, stay at the start while the rest scroll past under them, with a line at their end while scrolled. With scroll edges, the start fade and the start scroll button sit after them. When they'd leave too little room to scroll the rest, every column scrolls together. Nothing pins while the main column is hidden, the checkbox included. Group header rows scroll as before. The active row's outline and a focused row's ring stay whole over them.

**Content** `[review]`

- `content.1` Texts are localised.
- `content.2` Without localisation, the error, retry, loading, empty, expand, collapse, ungrouped and resize texts fall back to hard-coded English. This is on purpose, see the decision log.

**Accessibility** `[review]`

- `accessibility.1` Uses table, row, column header, row header and cell roles, with a row count and row indexes.
- `accessibility.2` Sorted columns carry `aria-sort`. Sortable headings contain a button.
- `accessibility.3` Row checkboxes have a localised name with the row's main value.
- `accessibility.4` The scroller is focusable when the table scrolls inside itself.
- `accessibility.5` After a mouse click on a heading, focus moves to the scroller. A keyboard click keeps focus on the sort button.
- `accessibility.6` The sticky copy of a group header hides its button and name from assistive technology, and its button is inert.
- `accessibility.7` Focused rows stay clear of the sticky group header.
- `accessibility.8` A page can return focus to a clickable row with `focusRow`, without scrolling. When the row isn't rendered, focus goes to the scroller.
- `accessibility.9` `[open]` Each resize handle is a focusable separator named after its column, with the column's width as its value, and comes after its heading in the Tab order. The left and right arrow keys change the width, further with Shift, Home and End jump to the least and widest width, and Enter or Space open the resize menu. When the menu closes, focus goes back to the handle, unless it closed because something else was pressed.
- `accessibility.10` `[open]` The resize menu is the way to resize without dragging (WCAG 2.2, 2.5.7 Dragging Movements). Each handle meets the minimum target size (2.5.8 Target Size).
- `accessibility.11` `[open]` The scroll buttons are named "Scroll left" and "Scroll right" by the way they point on screen, which swaps right to left. A button with nothing left to scroll its way can't be focused, and when the focused one hides at its end, focus moves to the other.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with `lit-virtualizer`. Sorting and filtering run in `sort-filter-worker.ts`. The worker only gets the values to sort by, or those of the filterable columns to search, and returns the rows as indices, as copying whole rows there and back blocks the page.
- Rows have one height from `--data-table-row-height`. `flexible-row-height` lets them grow instead, and `lit-virtualizer` measures each row. Its flow layout sizes rows outside the rendered range at the average height, which one very tall row, such as a long list of attributes, makes far too high, and the rows after it then jump. `DataTableFlowLayout` uses the height a row had when it was last rendered instead, kept by row key, as a search or sort moves rows to other indices. Rows it never rendered still get the average. The flow layout doesn't always honour a row of no height, so with `flexible-row-height` the room at the end goes on the scroller as a margin instead of an empty row.
- With `resizable-columns`, a column with a set width takes it as a fixed flex basis with the same least and most width, in its heading and its cells. Each column's least width is its heading text measured with a `Range`, unrounded, plus the sort arrow's room, the cell's padding and the handle. Resizable headings fill the header row's height, so their handles do too, and numeric columns get the handle's width as padding at both ends, so end-aligned headings and values stay clear of it. The resize handles use `ha-resize-handle`, which lazily renders `ha-dropdown` anchored to an `aria-hidden` element inside the pressed handle and carries Reset all widths in `menuItems`. The least widths are measured only when the columns change or a font loads, and the handles' values are written to them directly, so a drag renders once per move.
- `scroll-edges` reuses `ScrollFadeController`, as the scrolling badges do. The table measures the fades again whenever it sets the rows' width, as recycled rows don't report column width changes, and a solid mask strip keeps the rows' scrollbar out of the end fade. The fades are wider than `scrollFadeStyles`' own. The scroll buttons sit outside `.mdc-data-table__table`, whose mask would fade them, placed from the table's own top, and show from `ScrollFadeController`'s `start` and `end`, drawn while the pointer is over the table or by `:focus-within`, which the button's host matches while its inner button has focus. The header row passes its scroll back to the rows only when it didn't come from them, as setting the rows' position stops their smooth scroll. `haStyleScrollbar` sets `scrollbar-width` and `scrollbar-color`, which turn off Chrome's `-webkit-` scrollbar rules, so while the buttons can show both go back to `auto` and only `::-webkit-scrollbar:horizontal` hides. Firefox keeps its scrollbar.
- With `pin-main-column`, which columns are pinned comes from the column order alone; their offsets are measured after each update and written as custom properties, so the rows don't render again for them. The offsets start after the row's inset, such as a safe area. Pinned cells are sticky over a sticky `::before` on each row, as wide as the pinned columns and the inset and as tall as the row, which takes no room, hides the cells passing under, repeats the row's selected or hover tint, and draws the line while scrolled. It leaves room for the active row's outline and a focused row's ring, which it would otherwise cover.
- Filtering and sorting run one at a time. A change of `data` or `columns` goes through `throttle` at 100 ms: a change to an idle table shows as soon as its rows are ready, a stream of changes shows about every 100 ms, and the last change always shows. A new search, sort column or sort direction skips the throttle, as the user waits for it. A change that arrives while a filter or sort runs waits for it to finish, and the finished rows still show, so a slow sort is never thrown away before it shows. Only a new search drops the running one's rows, as they belong to the old search. When the worker fails, the run fails too and the next one starts a new worker.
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
