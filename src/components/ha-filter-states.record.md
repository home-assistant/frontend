---
component: State filter
element: ha-filter-states
code:
  - src/components/ha-filter-states.ts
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

# State filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A filter for the filter pane, built on `LitElement`. Shows the options the caller passes in as checkbox options.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: an `ha-expansion-panel` header with the caption, a count badge and a clear button.
2. **option**: a checkbox option with an optional icon and a label.

### Statements

**Function** `[review]`

- `function.1` Filters by a list of options given by the page. Each option can have an icon name or an icon path.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Collapsed: only the header shows. Expanded: the filter fills the rest of the pane and the list scrolls in its own container.
- `state.2` The badge and the clear button only show when something is selected.
- `state.3` Renders nothing until it has options.
- `state.4` `[open]` With more options than `FILTER_SEARCH_MIN_OPTIONS`, or while the search has text, a search box shows above the options.

**Behaviour** `[review]`

- `behaviour.1` The list is only rendered from the moment the filter expands until its collapse animation has ended.
- `behaviour.2` After a toggle, an empty selection is sent as an empty list, not as no value.
- `behaviour.3` `[open]` The search box narrows the options to those whose label or value contains the text, ignoring case. The none option shows when its label matches.

**Content** `[review]`

- `content.1` The caption and the option labels come from the caller.
- `content.2` `[open]` An option can have a description from the caller, shown as a second line under its label, and keywords that are not shown. The search matches both.

**Accessibility** `[review]`

- `accessibility.1` The list takes the caption as its accessible name. Without a caption the list has no name.

**Integration** `[review]`

- `integration.1` Reports each change to the page with the data table filter event.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that uses `FilterPanelController` and `filterPanelStyles` for the expand and collapse animation. It renders its list with `ha-filter-list`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
