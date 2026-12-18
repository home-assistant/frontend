---
component: Domains filter
element: ha-filter-domains
code:
  - src/components/ha-filter-domains.ts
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

# Domains filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-expansion-panel`, `ha-input-search` and `ha-list-selectable`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: the localised title, a count badge and a clear button.
2. **search**: a search field.
3. **list**: a checkbox option per domain, with its icon.

### Statements

**Function** `[review]`

- `function.1` Filters items by domain.

**Variants**

`[open]`

**States** `[review]`

- `state.1` The badge and clear button only show when at least one domain is selected.
- `state.2` Expanded: the panel fills the rest of the filter pane.
- `state.3` `[open]` The search only shows with more domains than `FILTER_SEARCH_MIN_OPTIONS`, or while it has text.

**Behaviour** `[review]`

- `behaviour.1` Only domains that have entities are listed.
- `behaviour.2` Search matches the domain and its name, ignoring case.

**Content** `[review]`

- `content.1` Domains are sorted by localised name. Icons fall back to the brand icon.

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

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
