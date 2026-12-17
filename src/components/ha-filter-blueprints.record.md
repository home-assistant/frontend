---
component: Blueprints filter
element: ha-filter-blueprints
code:
  - src/components/ha-filter-blueprints.ts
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

# Blueprints filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-expansion-panel` and `ha-list-selectable`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: the localised title, a count badge and a clear button.
2. **list**: a checkbox option per blueprint.

### Statements

**Function** `[review]`

- `function.1` Filters automations or scripts by the blueprint they use.

**Variants**

`[open]`

**States** `[review]`

- `state.1` The badge and clear button only show when at least one blueprint is selected.
- `state.2` Expanded: the panel fills the rest of the filter pane.

**Behaviour** `[review]`

- `behaviour.1` Blueprints of the given type load once, on first render. Blueprints with an error are left out.
- `behaviour.2` On a change it looks up the related items and fires the filter change with them.
- `behaviour.3` Expanding and collapsing are animated together with the other filters.

**Content**

`[open]`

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

A `LitElement` with the shared filter panel controller and styles. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                  | Reason                                                                                          | By           |
| ------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------ |
| before record | The related items are looked up again when it reconnects  | The config pages are cached, so an item may have been edited while the filter was not on screen | code comment |
| before record | A lookup result is dropped if the value changed meanwhile | So an older lookup cannot overwrite a newer one                                                 | code comment |
