---
component: Dropdown item
element: ha-dropdown-item
code:
  - src/components/ha-dropdown-item.ts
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

# Dropdown item

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome dropdown item, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **checkmark**: a checkbox icon, for checkbox items.
2. **icon**: optional leading icon.
3. **label**: the text.
4. **submenu**: optional nested menu.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Danger: the icon uses the danger colour.
- `variant.2` Mismatch: the JSDoc mentions variants and appearances, but the file only styles the icon for `danger` and adds no appearances.

**States** `[review]`

- `state.1` Selected: medium weight, primary colour and a quiet primary fill.
- `state.2` Checked and indeterminate: for checkbox items, a checked or minus box icon.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Long text wraps.

**Accessibility** `[review]`

- `accessibility.1` Checkbox items set `aria-checked` to mixed when indeterminate.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome dropdown item. Replaces the checkbox icon and adds the selected and indeterminate states.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision             | Reason                                                           | By           |
| ------------- | -------------------- | ---------------------------------------------------------------- | ------------ |
| before record | Long submenus scroll | So they don't run off the screen, like the label list on a phone | code comment |
