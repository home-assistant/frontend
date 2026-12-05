---
component: Choose selector
element: ha-selector-choose
code:
  - src/components/ha-selector/ha-selector-choose.ts
figma: "[open]"
related:
  - src/components/ha-selector/ha-selector.record.md
  - src/components/ha-button-toggle-group.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Choose selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Lets the user pick one of several selectors and renders it with `ha-selector`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: the label and a toggle group with one button per choice.
2. **selector**: an `ha-selector` for the active choice.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled is passed to the toggle group and the nested selector.

**Behaviour** `[review]`

- `behaviour.1` The active choice comes from the value's `active_choice`. Without it, it is guessed from the value: a number, a template, an entity ID, text or a duration. Else the first choice is used.
- `behaviour.2` The value keeps a value for each choice, so switching back restores the earlier value.
- `behaviour.3` Picking a constant choice sets that constant as its value.

**Content** `[review]`

- `content.1` Choice labels are translated through the selector's translation key, else the choice key is shown.
- `content.2` Required adds an asterisk to the label.

**Accessibility** `[review]`

- `accessibility.1` The label is plain text and isn't linked to the toggle group.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `choose` selector type.
- `integration.2` Renders `ha-selector` inside itself, so any selector type can be a choice.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-button-toggle-group` and a nested `ha-selector`. It exports a helper that builds the per-choice value. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
