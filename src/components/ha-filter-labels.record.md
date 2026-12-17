---
component: Label filter
element: ha-filter-labels
code:
  - src/components/ha-filter-labels.ts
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

# Label filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A filter for the filter pane, built on `LitElement`. It lists labels as checkbox options.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: an `ha-expansion-panel` header with the caption, a count badge and a clear button.
2. **search**: an `ha-input-search` above the list.
3. **label option**: a checkbox option that shows the label as an `ha-label`.
4. **manage labels**: a list button under the list.

### Statements

**Function** `[review]`

- `function.1` Lists all labels, sorted by name.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Collapsed: only the header shows. Expanded: the filter fills the rest of the pane and the list scrolls in its own container.
- `state.2` The badge and the clear button only show when something is selected.
- `state.3` `[open]` The search only shows with more labels than `FILTER_SEARCH_MIN_OPTIONS`, or while it has text.

**Behaviour** `[review]`

- `behaviour.1` The list is only rendered from the moment the filter expands until its collapse animation has ended.
- `behaviour.2` A search matches the label name or id.
- `behaviour.3` The manage labels button opens the labels settings page.

**Content** `[review]`

- `content.1` Each label shows its colour, icon and description tooltip.

**Accessibility** `[review]`

- `accessibility.1` The list takes the caption as its accessible name.

**Integration** `[review]`

- `integration.1` Reports each change to the page with the data table filter event.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that uses `FilterPanelController` and `filterPanelStyles` for the expand and collapse animation. It reads labels and translations from context. It renders its list with `ha-filter-list`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
