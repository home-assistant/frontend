---
component: Entity type filter
element: ha-filter-entity-types
code:
  - src/components/ha-filter-entity-types.ts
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

# Entity type filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A filter for the filter pane, built on `LitElement`. It lists entity domains and their device classes as a tree of checkbox options.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: an `ha-expansion-panel` header with the caption, a count badge and a clear button.
2. **search**: an `ha-input-search` above the list.
3. **list**: an `ha-list-selectable` with a checkbox option per domain and per device class.
4. **expand button**: an `ha-icon-button` on a domain row that has device classes.
5. **tree indicator**: an `ha-tree-indicator` on device class rows.

### Statements

**Function** `[review]`

- `function.1` Shows one row per domain that has entities, sorted by its localised name.
- `function.2` A domain with device classes can be expanded to show one child row per device class.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Collapsed: only the header shows. Expanded: the filter fills the rest of the pane and the list scrolls in its own container.
- `state.2` The badge and the clear button only show when something is selected.
- `state.3` A domain row is indeterminate when some, but not all, of its device classes are selected.
- `state.4` `[open]` The search only shows with more domains than `FILTER_SEARCH_MIN_OPTIONS`, or while it has text.

**Behaviour** `[review]`

- `behaviour.1` The list is only rendered from the moment the filter expands until its collapse animation has ended.
- `behaviour.2` Selecting a domain selects all its device classes. Selecting the last unselected device class of a domain turns into a selection of the domain.
- `behaviour.3` Deselecting one device class of a selected domain keeps the other device classes selected.
- `behaviour.4` A search matches the domain or device class slug and name. When it only matches device classes, the domain unfolds and shows just the matching ones.
- `behaviour.5` When the filter opens, domains with a selected device class are expanded.
- `behaviour.6` The badge counts a selected domain as all its device classes.
- `behaviour.7` The clear button removes the whole selection.

**Content** `[review]`

- `content.1` Domain and device class names are localised.
- `content.2` Entities without a device class get a generic shape icon. Binary sensor icons show their on state.

**Accessibility** `[review]`

- `accessibility.1` The list takes the caption as its accessible name.
- `accessibility.2` The expand button has a localised label that changes with its state.
- `accessibility.3` Enter and Space on the expand button don't reach the list, so they don't select the domain.

**Integration** `[review]`

- `integration.1` Reports each change to the page with the data table filter event.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that uses `FilterPanelController` and `filterPanelStyles` for the expand and collapse animation. It reads states and translations from context.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                    | Reason                                                                                                  | By           |
| ------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------ |
| before record | A selected domain counts for all of its device classes in the badge         | So collapsing the last one doesn't drop the count to one                                                | code comment |
| before record | While the filter is closed, the badge reuses the device classes it last saw | So it doesn't rescan every entity on each state change                                                  | code comment |
| before record | Enter and Space on the expand button are stopped                            | The list activates the focused row on those keys, which would select the domain instead of expanding it | code comment |
| before record | A toggled option is found from the clicked element, not from the list index | The list indexes items by registration order, which a search reorders                                   | code comment |
| before record | Selecting a domain also drops device classes the domain no longer has       | So a stale key can never sit next to the domain that covers it                                          | code comment |
| before record | Rows get extra block padding                                                | So a row with the expand button is as tall as one without                                               | code comment |
