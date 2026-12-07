---
component: Dropdown
element: ha-dropdown
code:
  - src/components/ha-dropdown.ts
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

# Dropdown

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome dropdown, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **trigger**: the slotted button, or an anchor element set from code.
2. **menu**: the popup with the items.

### Statements

**Function** `[review]`

- `function.1` Opens a menu of `ha-dropdown-item`s from a trigger.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The anchor can be set to another element than the slotted trigger.
- `behaviour.2` An `ha-icon-button` trigger is shown as selected while the menu is open.
- `behaviour.3` The menu flips instead of opening into the top or bottom safe area, and its height leaves room for it.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Mismatch: the JSDoc mentions variants and appearances, but this file adds none.
- `integration.2` Mismatch: the surface colour fallback ends with a stray comma inside `var()`, which makes the fallback invalid.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome dropdown and overrides how it finds its trigger and opens and closes the menu.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                          | Reason                                                                                                       | By           |
| ------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------ |
| before record | The menu flips away from the safe areas           | Opening into them would squeeze the menu with the height limit                                               | code comment |
| before record | The menu height is reduced by the safe-area inset | The auto size ignores safe areas, so a long menu could end up behind the Android navigation bar or the notch | code comment |
