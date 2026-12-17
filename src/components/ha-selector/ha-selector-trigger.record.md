---
component: Trigger selector
element: ha-selector-trigger
code:
  - src/components/ha-selector/ha-selector-trigger.ts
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

# Trigger selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders the automation editor `ha-automation-trigger` from `src/panels/config/automation/trigger/`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the editor.
2. **editor**: the `ha-automation-trigger` list editor.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled is passed to the editor.

**Behaviour** `[review]`

- `behaviour.1` A single trigger value is migrated and shown as a list.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The label is a plain `<label>` and isn't linked to the editor.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `trigger` selector type.
- `integration.2` Depends on automation editor code in `src/panels/config/automation/trigger/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-automation-trigger` from `src/panels/config/automation/trigger/`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
