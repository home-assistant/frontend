---
component: Voice assistant filter
element: ha-filter-voice-assistants
code:
  - src/components/ha-filter-voice-assistants.ts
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

# Voice assistant filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A filter for the filter pane, built on `LitElement`. Lists the known voice assistants, or the platforms a page passes in `assistants`, as checkbox options.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: an `ha-expansion-panel` header with the caption, a count badge and a clear button.
2. **option**: a checkbox option with the platform's brand icon and name.

### Statements

**Function** `[review]`

- `function.1` Lists every voice assistant that Home Assistant can expose entities to, or the platforms given in `assistants`.

**Variants** `[review]`

- `variant.1` Voice assistants: the default list, captioned "Voice assistants".
- `variant.2` Sharing platforms: the Entities page passes the voice assistants and Apple Home in `assistants`, and the caption "Shared with" in `label`.

**States** `[review]`

- `state.1` Collapsed: only the header shows. Expanded: the filter fills the rest of the pane and the list scrolls in its own container.
- `state.2` The badge and the clear button only show when something is selected.

**Behaviour** `[review]`

- `behaviour.1` The list is only rendered from the moment the filter expands until its collapse animation has ended.
- `behaviour.2` After a toggle, an empty selection is sent as an empty list, not as no value.

**Content** `[review]`

- `content.1` The voice assistant and platform names are product names and aren't localised.

**Accessibility** `[review]`

- `accessibility.1` The list takes the caption, `label` when given, as its accessible name.

**Integration** `[review]`

- `integration.1` Reports each change to the page with the data table filter event.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that uses `FilterPanelController` and `filterPanelStyles` for the expand and collapse animation.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
