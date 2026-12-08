---
component: Tile icon
element: ha-tile-icon
code:
  - src/components/tile/ha-tile-icon.ts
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

# Tile icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that shows an `ha-icon`, an `ha-svg-icon` or an image. Only used by dashboard cards, and by the skeleton helper.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **container**: the round area.
2. **background**: a tinted layer behind the icon, only when interactive.
3. **icon**: an image, an icon by name, an icon by SVG path, or the `icon` slot.
4. **extra content**: the default slot, for example a badge.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Image: fills the container, cropped, without a background.
- `variant.2` Icon: by name (`ha-icon`) or by SVG path (`ha-svg-icon`). An image wins over a name, and a name wins over a path.

**States** `[review]`

- `state.1` Not interactive: no pointer events, not focusable, no role.
- `state.2` Interactive: a button you can focus, with a tinted background.
- `state.3` Hover, when interactive: the background gets stronger.
- `state.4` Held down, when interactive: the icon scales up.
- `state.5` Focus visible: a focus ring around the container.

**Behaviour** `[review]`

- `behaviour.1` Tap, hold and double tap come from the dashboard action handler, bound on every update.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` When interactive, the accessible label is the accessible name.
- `accessibility.2` The image has an empty `alt`, so it is decorative.

**Integration** `[review]`

- `integration.1` Imports the action handler from `src/panels/lovelace/`, so this component depends on dashboard code.
- `integration.2` Mismatch: the JSDoc lists one custom property. The code also sets four `--tile-icon-*` variables on the host, and tile cards override them.
- `integration.3` Mismatch: the JSDoc doesn't mention `interactive`, which decides whether the icon is a button.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders an `ha-icon`, an `ha-svg-icon` or an `img` inside a container.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
