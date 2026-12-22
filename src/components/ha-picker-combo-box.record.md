---
component: Picker combo box
element: ha-picker-combo-box
code:
  - src/components/ha-picker-combo-box.ts
figma: "[open]"
related:
  - src/components/ha-section-title.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Picker combo box

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement` with `ScrollableFadeMixin`. The search field and list inside a picker, used by `ha-generic-picker`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **search**: an `ha-input-search` at the top.
2. **section chips**: optional `ha-filter-chip` elements to show one section, with optional separators.
3. **section title**: a sticky `ha-section-title` for the section in view.
4. **list**: a plain or virtualized selectable list of `ha-list-item-option` rows.
5. **status**: a visually hidden live region with the number of results or the active row.

### Statements

**Function** `[review]`

- `function.1` Filters items with a fuzzy, multi-term search. The caller can give its own search keys and search function.
- `function.2` Can add a custom value row for the search text, and extra rows for any search.
- `function.3` Fires `value-changed` and `index-selected` when a row is picked. Ctrl or Cmd marks it to open in a new tab.

**Variants** `[review]`

- `variant.1` Mode: `popover` (default), `dialog`. In dialog mode the list fills the sheet and gets padding for the safe area.

**States** `[review]`

- `state.1` Empty: a row with a localised text when there are no items or no matches.
- `state.2` The selected value is shown as selected and scrolled into view when the list opens.
- `state.3` Mismatch: `disabled`, `required` and `autofocus` are declared but the code never reads them. `clearable` is only used in styles.

**Behaviour** `[review]`

- `behaviour.1` Lists up to a fixed number of items without sections render as a plain list that sizes to its content. Longer lists are virtualized.
- `behaviour.2` While searching, the top match is highlighted so Enter picks it.
- `behaviour.3` When only one option is left, Enter picks it.
- `behaviour.4` Sorted by sorting label unless sections are used or sorting is off.
- `behaviour.5` Mismatch: the sort returns 0 as soon as one item has no sorting label, so the checks after it never run and such items keep an undefined order.

**Content** `[review]`

- `content.1` The search placeholder, custom item label and empty texts fall back to hard-coded English when localisation isn't available. This is on purpose, see the decision log.

**Accessibility** `[review]`

- `accessibility.1` Arrow keys, Home, End, Page Up and Page Down move the active row while focus stays in the search field.
- `accessibility.2` Held arrow keys keep moving.
- `accessibility.3` The number of matches is announced in a status region once typing pauses.
- `accessibility.4` Section chips have a localised label that says they filter by that section.
- `accessibility.5` Focus is delegated to the search field.
- `accessibility.6` When a key moves the active row, the status region reads the row's text, whether it is the selected item, and its place among the rows that can be picked.
- `accessibility.7` The search field takes `accessibleLabel` as its name, falling back to the label or localized search text.
- `accessibility.8` With no active row, Arrow Down starts on the selected enabled option or the first enabled option. Arrow Up starts on the selected enabled option or the last enabled option.
- `accessibility.9` The listbox takes the same accessible name as the search field in both the plain and virtualized lists.
- `accessibility.10` Custom rows can provide additional identifying text for the active-row announcement.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `ScrollableFadeMixin`. Uses `ha-list-selectable` or `ha-list-selectable-virtualized`, and Fuse for search.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                 | Reason                                                                                                                                                                                                                          | By           |
| ------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Short lists without sections skip the virtualizer                        | So the popover can size to its content instead of filling a fixed height                                                                                                                                                        | code comment |
| before record | Rows can be left out of the result count                                 | So rows offered for any search, like "Ask Assist", aren't counted as results                                                                                                                                                    | code comment |
| before record | The virtualized list waits until the surface is shown                    | So it never measures rows through the opening animation's scale                                                                                                                                                                 | code comment |
| before record | The status message is cleared when the rows change                       | So the new message is read out even when its text is the same                                                                                                                                                                   | code comment |
| before record | The top match is highlighted whenever the rows change while searching    | Enter picks the top match                                                                                                                                                                                                       | code comment |
| before record | The selected row is scrolled to before the surface animates in           | So the list doesn't jump at the end of the animation                                                                                                                                                                            | code comment |
| before record | The list mode is only decided by the full list                           | Filtering keeps the mode the list opened with                                                                                                                                                                                   | code comment |
| before record | The number of matches is announced once typing pauses                    | Focus stays in the search field, so screen readers hear nothing when the list changes, and the count shouldn't compete with each typed character                                                                                | code comment |
| before record | The virtualized list gets a new row renderer when what rows show changes | It only renders its rows again when the renderer changes                                                                                                                                                                        | code comment |
| before record | Placeholder rows in the plain list are wrapped in a list item            | So list indexes stay equal to item indexes                                                                                                                                                                                      | code comment |
| before record | Section titles are left out of the search index                          | Fuse would index every row as text when the first one is a title                                                                                                                                                                | code comment |
| before record | Mouse down on the list doesn't move focus                                | A focus change would scroll the list to the active row and make the click miss                                                                                                                                                  | code comment |
| 2026-12-16    | English fallback when a translation is missing, on purpose               | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten  |
| 2026-12       | The active row is read out in the status region                          | Focus stays in the search field, so NVDA with Chrome said nothing when arrow keys moved the active row                                                                                                                          | #55484       |
