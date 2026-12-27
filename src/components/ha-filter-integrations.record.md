---
component: Integration filter
element: ha-filter-integrations
code:
  - src/components/ha-filter-integrations.ts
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

# Integration filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A filter for the filter pane, built on `LitElement`. It lists integrations as checkbox options.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: an `ha-expansion-panel` header with the caption, a count badge and a clear button.
2. **search**: an `ha-input-search` above the list.
3. **integration option**: a checkbox option with the integration icon and name.
4. **counts**: optional `ha-badge` items under the name, each with a tooltip.

### Statements

**Function** `[review]`

- `function.1` Lists integrations from the manifests, sorted by localised name. Entity, system and hardware integrations are left out.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Collapsed: only the header shows. Expanded: the filter fills the rest of the pane and the list scrolls in its own container.
- `state.2` The badge and the clear button only show when something is selected.
- `state.3` The list only shows once the manifests have loaded.
- `state.4` `[open]` The search only shows with more listed integrations than `FILTER_SEARCH_MIN_OPTIONS`, or while it has text.

**Behaviour** `[review]`

- `behaviour.1` The list is only rendered from the moment the filter expands until its collapse animation has ended.
- `behaviour.2` A search matches the integration name or domain.
- `behaviour.3` Loads the backend title translations on first render.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The list takes the caption as its accessible name.
- `accessibility.2` Each count badge has the image role and its label as accessible name.

**Integration** `[review]`

- `integration.1` Reports each change to the page with the data table filter event.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that uses `FilterPanelController` and `filterPanelStyles` for the expand and collapse animation. It reads translations and manifests from context. It renders its list with `ha-filter-list`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
