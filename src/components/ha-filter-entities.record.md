---
component: Entities filter
element: ha-filter-entities
code:
  - src/components/ha-filter-entities.ts
figma: "[open]"
related:
  - src/components/ha-expansion-panel.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entities filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-expansion-panel`, `ha-input-search` and `ha-list-selectable-virtualized`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: the localised title, a count badge and a clear button.
2. **search**: a search field.
3. **list**: a virtualised checkbox option per entity, with its state icon.

### Statements

**Function** `[review]`

- `function.1` Filters items by entity.

**Variants**

`[open]`

**States** `[review]`

- `state.1` The badge and clear button only show when at least one entity is selected.
- `state.2` Expanded: the panel fills the rest of the filter pane.
- `state.3` `[open]` The search only shows with more entities than `FILTER_SEARCH_MIN_OPTIONS`, or while it has text.

**Behaviour** `[review]`

- `behaviour.1` Entities of the filtered type's own domain are left out.
- `behaviour.2` Search matches the entity ID and name, ignoring case.
- `behaviour.3` On a change it looks up the related items and fires the filter change with them. A pattern looks up every entity whose name or entity ID it matches.

**Content** `[review]`

- `content.1` Entities are sorted by formatted name.

**Accessibility** `[review]`

- `accessibility.1` The list is named by the localised title.
- `accessibility.2` The clear button sits inside the panel header, which has the button role.
- `accessibility.3` Mismatch: unlike `ha-filter-devices`, the clear button has no key handler, so Enter or Space on it also reaches the panel header's toggle handling.

**Integration** `[review]`

- `integration.1` Fires `data-table-filter-changed` for the data table filter pane.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with the shared filter panel controller and styles. It renders its list with `ha-filter-list`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                  | Reason                                                                                          | By           |
| ------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------ |
| before record | The related items are looked up again when it reconnects  | The config pages are cached, so an item may have been edited while the filter was not on screen | code comment |
| before record | A lookup result is dropped if the value changed meanwhile | So an older lookup cannot overwrite a newer one                                                 | code comment |
| before record | The list rows are re-rendered when the value changes      | The rows themselves don't change with the value                                                 | code comment |
