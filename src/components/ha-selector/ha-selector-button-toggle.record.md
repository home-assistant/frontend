---
component: Button toggle selector
element: ha-selector-button_toggle
code:
  - src/components/ha-selector/ha-selector-button-toggle.ts
figma: "[open]"
related:
  - src/components/ha-button-toggle-group.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Button toggle selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-button-toggle-group`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: plain text before the group.
2. **group**: one toggle button per option.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Mismatch: disabled isn't passed to the toggle group. The buttons stay enabled and only the change is ignored.

**Behaviour** `[review]`

- `behaviour.1` Options can be plain values or objects with a label.
- `behaviour.2` Labels are translated through the selector's translation key when there is one.
- `behaviour.3` Options are sorted by label in the user's language when the selector asks for it.

**Content** `[review]`

- `content.1` On narrow screens the group fills the row.
- `content.2` Mismatch: the helper text is accepted but never rendered.

**Accessibility** `[review]`

- `accessibility.1` The label is plain text and isn't linked to the group.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `button_toggle` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that builds the buttons and renders `ha-button-toggle-group`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
