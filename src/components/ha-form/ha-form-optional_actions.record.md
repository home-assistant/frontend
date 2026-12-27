---
component: Form optional actions
element: ha-form-optional_actions
code:
  - src/components/ha-form/ha-form-optional_actions.ts
figma: "[open]"
related:
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form optional actions

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The field `ha-form` renders for an `optional_actions` schema.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **fields**: a nested `ha-form` with the actions that are shown, each after a divider.
2. **divider**: an `ha-form-divider` above the add button.
3. **add button**: an `ha-button` that opens a dropdown of the hidden actions.

### Statements

**Function** `[review]`

- `function.1` Shows only the actions that have data or were added, and lets people add the others from a menu.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` An action shows as soon as its name is in the data.
- `behaviour.2` Picking an action from the menu shows its field.
- `behaviour.3` Shown actions stay shown, even when their data is removed.
- `behaviour.4` The add button is hidden when every action is shown.

**Content** `[review]`

- `content.1` Menu items use the computed label, or the action name without one.
- `content.2` The add button falls back to the English "Add interaction" when no localize function is passed. This is on purpose, see the decision log.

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

A `LitElement` that renders `ha-form`, `ha-form-divider`, `ha-button` and `ha-dropdown`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                   | Reason                                                                                                                                                                                                                          | By          |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten |
