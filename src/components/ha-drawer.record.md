---
component: Drawer
element: ha-drawer
code:
  - src/components/ha-drawer.ts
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

# Drawer

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The modal type uses the Web Awesome drawer `wa-drawer`, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **sidebar**: the default slot.
2. **app content**: the main content next to or behind the sidebar.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Type: permanent (default), `dismissible` or `modal`.
- `variant.2` Direction: `ltr` or `rtl`.

**States** `[review]`

- `state.1` Dismissible and closed: the sidebar slides out and the content takes the full width.
- `state.2` Modal and open: the sidebar opens over the content and closes on a click outside.

**Behaviour** `[review]`

- `behaviour.1` In modal mode a horizontal swipe towards the start closes the drawer, by speed or by distance.
- `behaviour.2` Fires a drawer-closed event when the modal drawer has closed.
- `behaviour.3` Fires a layout transition event on the window while the sidebar width or position animates.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The modal drawer is named by the accessible label.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own layout for the permanent and dismissible types, and `wa-drawer` for the modal type. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                           | Reason                                                          | By           |
| ------------- | -------------------------------------------------- | --------------------------------------------------------------- | ------------ |
| before record | Only this drawer's own after-hide event is handled | Nested Web Awesome components like tooltips fire the same event | code comment |
