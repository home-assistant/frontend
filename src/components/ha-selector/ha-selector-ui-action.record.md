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

Wraps `hui-action-editor`. The editor lives in `src/panels/lovelace/components/`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Mismatch: the component has no disabled property and passes none, so the editor stays editable when the form is disabled.

**Behaviour** `[review]`

- `behaviour.1` The actions on offer and the default action come from the selector.
- `behaviour.2` The helper text is passed as the editor's tooltip text, which the editor shows in an info button next to the label above the field.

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

A `LitElement` that renders `hui-action-editor` from `src/panels/lovelace/components/` and fires its value again. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
