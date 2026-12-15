---
component: UI action selector
element: ha-selector-ui_action
code:
  - src/components/ha-selector/ha-selector-ui-action.ts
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

# UI action selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Takes its action types from `hui-action-editor` in `src/panels/lovelace/components/`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

- `variant.1` `[open]` Prototype, not decided: the actions in the dropdown have icons, and there is no separate default entry. The default action is shown as picked.
- `variant.2` `[open]` Prototype, not decided: perform action is picked and set up in a dialog, and shown as a row like an automation action.

**States** `[review]`

- `state.1` Disabled: the dropdown and the fields below it can't be changed.

**Behaviour** `[review]`

- `behaviour.1` The actions on offer and the default action come from the selector.
- `behaviour.2` The helper text is passed to the dropdown.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `ui_action` selector type.
- `integration.2` The older `ui-action` key maps to this selector.
- `integration.3` Depends on dashboard code in `src/panels/lovelace/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders an `ha-select` with the actions and the fields of the picked action. Perform action opens `dialog-perform-action` from `src/dialogs/perform-action/`, which holds an `ha-service-control`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
