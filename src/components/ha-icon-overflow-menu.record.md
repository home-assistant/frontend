---
component: Icon overflow menu
element: ha-icon-overflow-menu
code:
  - src/components/ha-icon-overflow-menu.ts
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

# Icon overflow menu

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows actions as icon buttons, or in an overflow menu on narrow screens.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **trigger**: an `ha-icon-button` with a vertical dots icon, on narrow screens.
2. **menu**: an `ha-dropdown` with an `ha-dropdown-item` per action, on narrow screens.
3. **icon buttons**: an `ha-icon-button` per action with an optional tooltip, on wide screens.
4. **divider**: a divider between actions.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Narrow: all actions in a dropdown menu.
- `variant.2` Wide: a row of icon buttons. Actions marked as narrow only are left out.

**States** `[review]`

- `state.1` Actions can be disabled.
- `state.2` Warning actions use the danger variant in the menu. The wide icon buttons have no warning style.
- `state.3` Renders nothing without actions.

**Behaviour** `[review]`

- `behaviour.1` Clicks inside the menu and the menu opening don't reach parent elements.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The trigger has a localised label, unless a label is given.
- `accessibility.2` Each icon button takes the action label as name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-dropdown` with `ha-dropdown-item` and the Web Awesome divider, or `ha-icon-button` with `ha-tooltip`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
