---
component: Control select menu
element: ha-control-select-menu
code:
  - src/components/ha-control-select-menu.ts
figma: "[open]"
related:
  - src/components/ha-dropdown.record.md
  - src/components/ha-dropdown-item.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Control select menu

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-dropdown` and `ha-dropdown-item`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **trigger**: a native button with the icon, label, value and optional arrow.
2. **icon**: the selected option's icon, a custom icon or the icon slot.
3. **label**: the field label, above the value.
4. **value**: the selected option's label.
5. **arrow**: optional menu-down icon.
6. **menu**: the dropdown with one item per option.

### Statements

**Function** `[review]`

- `function.1` Shows the selected option and opens a menu of options.

**Variants** `[review]`

- `variant.1` Show arrow: adds a menu-down icon at the end.
- `variant.2` Hide label: the label is visually hidden.

**States** `[review]`

- `state.1` Disabled: only the trigger is rendered, without the dropdown, in disabled colours.
- `state.2` No value: the label is shown at full size.
- `state.3` Selected: the matching menu item is marked selected.
- `state.4` Focus visible: a ring around the trigger.
- `state.5` Mismatch: `required` adds a `select-required` class, but no style uses it.

**Behaviour** `[review]`

- `behaviour.1` The menu is at least as wide as the trigger.
- `behaviour.2` The component does not change its value or fire its own change event. The caller listens to the dropdown's select event.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` A visually hidden label stays part of the trigger's accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-dropdown` with a native trigger button.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                            | Reason                                                | By           |
| ------------- | ----------------------------------- | ----------------------------------------------------- | ------------ |
| before record | The trigger sets a stacking context | So Safari clips the background to the rounded corners | code comment |
