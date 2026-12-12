---
component: Devices filter
element: ha-filter-devices
code:
  - src/components/ha-filter-devices.ts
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

# Devices filter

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
3. **list**: a virtualised checkbox option per device.

### Statements

**Function** `[review]`

- `function.1` Filters items by device.

**Variants**

`[open]`

**States** `[review]`

- `state.1` The badge and clear button only show when at least one device is selected.
- `state.2` Expanded: the panel fills the rest of the filter pane.
- `state.3` `[open]` The search only shows with more devices than `FILTER_SEARCH_MIN_OPTIONS`, or while it has text.

**Behaviour** `[review]`

- `behaviour.1` Search matches the device name, ignoring case.
- `behaviour.2` Arrow down in the search field moves focus to the list.
- `behaviour.3` On a change it looks up the related items and fires the filter change with them. Disabled entities can be included. A pattern looks up every device whose name it matches.
- `behaviour.4` With `no-lookup`, it fires the filter change without looking anything up, for a page that matches the items itself. Off by default.

**Content** `[review]`

- `content.1` Devices are sorted by display name.

**Accessibility** `[review]`

- `accessibility.1` The clear button sits inside the panel header, which has the button role.
- `accessibility.2` Enter and Space on the clear button clear the filter without reaching the panel header.
- `accessibility.3` The device list is named Devices, like the lists of the other filters.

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

| Date          | Decision                                                  | Reason                                                                                          | By                              |
| ------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------- |
| before record | The related items are looked up again when it reconnects  | The config pages are cached, so an item may have been edited while the filter was not on screen | code comment                    |
| before record | A lookup result is dropped if the value changed meanwhile | So an older lookup cannot overwrite a newer one                                                 | code comment                    |
| before record | The list rows are re-rendered when the value changes      | The rows themselves don't change with the value                                                 | code comment                    |
| 2026-12-09    | The device list is named Devices                          | It now renders with `ha-filter-list`, which names the list like the other filters               | shared filter list pull request |
