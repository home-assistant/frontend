---
component: List item option
element: ha-list-item-option
code:
  - src/components/item/ha-list-item-option.ts
figma: "[open]"
related:
  - src/components/item/ha-list-item-base.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# List item option

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-list-item-base`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **checkbox**: a decorative `ha-checkbox`, in checkbox appearance.
2. **ripple**: the press and hover effect.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Appearance: `line` (default) highlights the row; `checkbox` shows a checkbox.
- `variant.2` Selection position: `start` (default) or `end`, the side the checkbox sits on.

**States** `[review]`

- `state.1` Selected, in line appearance: the row gets the selected background and the primary text colour.
- `state.2` Selected, in checkbox appearance: the checkbox is checked.
- `state.3` Indeterminate: the checkbox shows the indeterminate state.
- `state.4` Active, in line appearance: the keyboard highlight shows, also on a selected row.
- `state.5` Disabled: no selected background, and the checkbox is disabled.
- `state.6` Interactive by default.

**Behaviour** `[review]`

- `behaviour.1` Selection is set by the parent selectable list, not by the row.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Has the role `option`, with `aria-selected` and `aria-disabled`.
- `accessibility.2` An indeterminate row gets a localised description that says it is partly selected.
- `accessibility.3` The checkbox is inert, so it isn't a separate control.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaListItemBase` and renders its own base with `ha-ripple` and an inert `ha-checkbox`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                             | Reason                                                                                 | By           |
| ------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------ |
| before record | An indeterminate row is described as partly selected | The `option` role has no mixed state, and the row would otherwise read as not selected | code comment |
