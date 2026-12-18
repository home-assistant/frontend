---
component: Floor and area tree
element: ha-floor-area-tree
code:
  - src/components/ha-floor-area-tree.ts
figma: "[open]"
related:
  - src/components/list/ha-list-selectable.record.md
  - src/components/ha-tree-indicator.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Floor and area tree

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that lists floors with their areas as a tree of checkbox options, built on `ha-list-selectable`. It shows the selection it is given and reports changes, and leaves storing the value to the element that uses it.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **list**: an `ha-list-selectable` with multiple selection.
2. **no area option**: the first checkbox option, for items without an area. Only in the no area variant.
3. **floor option**: a checkbox option with the floor icon.
4. **area option**: a checkbox option with the area icon, or a default area icon when the area has none. Under a floor it is nested with a tree indicator.
5. **other areas heading**: a presentational row above the areas without a floor, only when there are floors.

### Statements

**Function** `[review]`

- `function.1` Lets the user pick floors and areas, and optionally items without an area.

**Variants** `[review]`

- `variant.1` Default: floors and areas only.
- `variant.2` No area: adds the no area option at the top.
- `variant.3` Supporting text: a line below each floor and area that the element that uses it provides, like how many items it holds.

**States** `[review]`

- `state.1` A floor is selected when it is in the value or all its areas are, and indeterminate when only some of its areas are.
- `state.2` An area shows as selected when it is in the value or its floor is.
- `state.3` Areas without a floor are listed after the floors. They are only nested under the other areas heading when there are floors.
- `state.4` Mismatch: an area whose floor is not in the floor registry is listed nowhere. `getFloorsWithAreas` in `data/floor_registry.ts` checks for such areas, but against its own lookup of the areas' floors, so it never finds one.

**Behaviour** `[review]`

- `behaviour.1` Selecting a floor stands for all its areas, also the ones added to it later, and removes its areas from the value.
- `behaviour.2` Deselecting one area of a selected floor deselects the floor and keeps its other areas.
- `behaviour.3` Selecting the last unselected area of a floor selects the floor instead.
- `behaviour.4` Each change is reported with the whole new value. The tree doesn't keep the value itself: a checkbox only changes when the value it is given does.
- `behaviour.5` Floors and areas update when the registries change.
- `behaviour.6` `[open]` Given a filter, it only shows what matches, ignoring case. A floor whose name matches shows with all its areas; otherwise only its matching areas show, and a floor with none is hidden. The no area option shows when its label matches. A floor's checkbox still reflects all its areas, not only those shown.
- `behaviour.7` `[open]` With `pattern-filter`, `*` in the filter matches anything, as in a typed area pattern, so the tree shows the areas the pattern would match. Floor names are matched the same way, and a floor whose name matches still shows with all its areas, so a floor can be found by its name. Off by default.

**Content** `[review]`

- `content.1` The no area option and the other areas heading are localised. Floor and area names come from the registries.

**Accessibility** `[review]`

- `accessibility.1` The list takes its accessible name from the label the element that uses it passes.
- `accessibility.2` In right-to-left languages the tree indicators are mirrored and sit on the right.

**Integration** `[review]`

- `integration.1` Reads areas, floors and translations from context.
- `integration.2` Uses the same value as the floor and area filter of the data tables.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders an `ha-list-selectable` with `ha-list-item-option` rows and `ha-tree-indicator` for nested areas. The floors with their areas come from `getFloorsWithAreas` in `data/floor_registry.ts`, and the selection logic from `floorSelection` and `toggleFloorArea` in `data/data_table_filters.ts`. Used by `ha-filter-floor-areas`, and by the Where page of Apple Home, which shows how many entities each floor and area has.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                        | Reason                                                                    | By                                                              |
| ---------- | ----------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 2026-12-07 | Split the tree out of the floor and area filter | So other pages that let users pick floors and areas can use the same list | [#56577](https://github.com/home-assistant/frontend/pull/56577) |
