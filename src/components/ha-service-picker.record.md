---
component: Action picker
element: ha-service-picker
code:
  - src/components/ha-service-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Action picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Wraps `ha-generic-picker` with the actions Home Assistant offers.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Lists every action with its icon, name, description and integration name.
- `function.2` Fires `value-changed` and `change`. Values that aren't valid action IDs are ignored.

**Variants** `[review]`

- `variant.1` Show service ID: the action ID is shown as an extra line.

**States** `[review]`

- `state.1` An action that doesn't exist shows its ID with a default icon, and a localised unknown text.
- `state.2` Mismatch: `disabled` is declared but not passed to the picker, so the picker can't be disabled.

**Behaviour** `[review]`

- `behaviour.1` Search matches the name, description, integration name and action ID.
- `behaviour.2` Sorted by action ID.

**Content** `[review]`

- `content.1` Names and descriptions are localised from the integration's translations.

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker` with its own row and value renderers.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
