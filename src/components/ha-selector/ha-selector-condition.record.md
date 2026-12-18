---
component: Condition selector
element: ha-selector-condition
code:
  - src/components/ha-selector/ha-selector-condition.ts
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

# Condition selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders the automation editor `ha-automation-condition` from `src/panels/config/automation/condition/`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the editor.
2. **editor**: the `ha-automation-condition` list editor.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled is passed to the editor.

**Behaviour** `[review]`

- `behaviour.1` Expand all and collapse all are passed on to the editor.
- `behaviour.2` Condition options can show in the sidebar when the selector asks for it.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The label is a plain `<label>` and isn't linked to the editor.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `condition` selector type.
- `integration.2` Depends on automation editor code in `src/panels/config/automation/condition/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-automation-condition` from `src/panels/config/automation/condition/`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
