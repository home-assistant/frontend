---
component: Logbook cause filter
element: ha-filter-logbook-causes
code:
  - src/components/ha-filter-logbook-causes.ts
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

# Logbook cause filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A filter for the filter pane, built on `LitElement`. It lists what can cause a logbook entry.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: an `ha-expansion-panel` header with the caption, a count badge and a clear button.
2. **person option**: a checkbox option with an `ha-user-badge` and the person's name.
3. **group option**: a checkbox option with an icon, for automations, scripts, integrations and other causes.

### Statements

**Function** `[review]`

- `function.1` Lists one option per person that is linked to a user, sorted by name, then the fixed cause groups.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Collapsed: only the header shows. Expanded: the filter fills the rest of the pane and the list scrolls in its own container.
- `state.2` The badge and the clear button only show when something is selected.

**Behaviour** `[review]`

- `behaviour.1` The list is only rendered from the moment the filter expands until its collapse animation has ended.
- `behaviour.2` There is no search field.

**Content** `[review]`

- `content.1` Person names come from the entity name formatter. Group names are localised.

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

A `LitElement` that uses `FilterPanelController` and `filterPanelStyles` for the expand and collapse animation. It reads states, formatters and translations from context.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
