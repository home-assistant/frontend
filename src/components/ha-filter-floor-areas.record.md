---
component: Floor and area filter
element: ha-filter-floor-areas
code:
  - src/components/ha-filter-floor-areas.ts
figma: "[open]"
related:
  - src/components/ha-floor-area-tree.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Floor and area filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A filter for the filter pane, built on `LitElement`. It lists floors with their areas, areas without a floor and a no-area option.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: an `ha-expansion-panel` header with the caption, a count badge and a clear button.
2. **no area option**: the first checkbox option, for items without an area.
3. **floor option**: a checkbox option with the floor icon.
4. **area option**: a checkbox option with the area icon, nested under its floor with a tree indicator.
5. **other areas heading**: a presentational row above areas without a floor, only when there are floors.
6. **helper**: the search's hint, a line of text under it, only with `allow-patterns`.
7. **match option**: a checkbox option for the search text as a pattern, only with `allow-patterns`.
8. **pattern option**: a ticked checkbox option for each picked pattern.

### Statements

**Function** `[review]`

- `function.1` Filters a table by floor, area or by items without an area.
- `function.2` With a type set, looks up the related items of the selected floors and areas, and sends their ids with the filter value.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Collapsed: only the header shows. Expanded: the filter fills the rest of the pane and the list scrolls in its own container.
- `state.2` The badge and the clear button only show when something is selected.
- `state.3` A floor is selected when all its areas are selected, and indeterminate when only some are.
- `state.4` An area shows as selected when its floor is selected.
- `state.5` `[open]` With more floors and areas together than `FILTER_SEARCH_MIN_OPTIONS`, or while the search has text, a search box shows above the list.

**Behaviour** `[review]`

- `behaviour.1` The list is only rendered from the moment the filter expands until its collapse animation has ended.
- `behaviour.2` Selecting or deselecting a floor applies to all its areas.
- `behaviour.3` The lookup runs again when the value changes, and when the registries change in a way that affects the selection.
- `behaviour.4` When it is connected again with a selection, it runs the lookup again.
- `behaviour.5` Items without an area are worked out from the device and entity registries, and match the area column of each table.
- `behaviour.6` The clear button removes the whole selection and clears the list.
- `behaviour.7` `[open]` The search box's text is the floor and area tree's filter. See its `behaviour.6`.
- `behaviour.8` `[review]` With `no-lookup`, it fires the filter change without looking anything up, for a page that matches the items itself. Off by default.
- `behaviour.9` `[open]` With `allow-patterns`, the search always shows with the helper, and the match option and the pattern options show above the tree, like in `ha-filter-list`. The tree then matches the search text as a pattern, so it shows what the match option would match. Ticking the match option adds the trimmed search text to the value's patterns and clears the search; the page matches area names against them. Off by default, and only with `no-lookup`. When a focused match or pattern option goes away on a tick or untick, focus moves to the new pattern's option, or else to the option that takes its place, or the search when none is left.

**Content** `[review]`

- `content.1` The caption, the no-area option and the other areas heading are localised.

**Accessibility** `[review]`

- `accessibility.1` The list takes the caption as its accessible name.
- `accessibility.2` Enter and Space on the clear button clear the filter and don't reach the expansion panel.
- `accessibility.3` `[review]` The helper is the search's hint, so a screen reader reads it as the search's description.

**Integration** `[review]`

- `integration.1` Uses the backend search to find related items.
- `integration.2` Reports each change to the page with the data table filter event.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that uses `FilterPanelController` and `filterPanelStyles` for the expand and collapse animation. It reads the area, floor, device and entity registries, states and the API from context. The list of floors and areas is an `ha-floor-area-tree` in its no area variant. See its record.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                              | Reason                                                                                                         | By           |
| ------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Plain state updates keep the previous set of state ids                                                | Only a state being added or removed can change the entities without a registry entry, so this avoids rerenders | code comment |
| before record | The lookup runs again when the filter is connected again                                              | The config pages are cached, so an item may have been edited while the filter was not on screen                | code comment |
| before record | A lookup result is dropped when the value changed while it ran                                        | So an outdated lookup never overrides a newer one                                                              | code comment |
| before record | Entities and helpers use the device's area when they have none, automations, scripts and scenes don't | This matches the area column of each table                                                                     | code comment |
| before record | Entities without a registry entry count as having no area                                             | They can't have an area                                                                                        | code comment |
