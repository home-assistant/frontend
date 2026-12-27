---
component: Tile container
element: ha-tile-container
code:
  - src/components/tile/ha-tile-container.ts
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

# Tile container

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The layout and click area of a tile: icon, info and features. Only used by dashboard cards.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **background**: covers the whole tile. A button with a ripple when interactive.
2. **icon**: a slot for the tile icon.
3. **info**: a slot for the tile info.
4. **inline features**: a slot for a feature next to the content.
5. **features**: a slot for features below the content.

### Statements

**Function** `[review]`

- `function.1` Lays out a tile and makes its background the main action when interactive.

**Variants** `[review]`

- `variant.1` Feature position: `bottom` (default) or `inline`.
- `variant.2` Vertical: the icon sits above the centred info.
- `variant.3` Fixed info height: every tile reserves the same height for its info, so tiles in a grid line up.

**States** `[review]`

- `state.1` Interactive: the background is a button with a ripple.
- `state.2` Focused: a `focused` attribute is set on the host while the background has keyboard focus.

**Behaviour** `[review]`

- `behaviour.1` Tap, hold and double tap actions come from the dashboard action handler.
- `behaviour.2` Clicks and actions inside the content and features don't reach the background.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` When interactive, the background has the `button` role, is focusable and is labelled by the info. The info itself is hidden from screen readers, so it isn't read twice.

**Integration** `[review]`

- `integration.1` Depends on the action handler directive in `src/panels/lovelace/common/directives/`.
- `integration.2` Inline features are sized to the dashboard's grid column.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own layout, using `ha-ripple`. It sets private variables that `ha-tile-info` reads for the fixed info height.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                             | Reason                                                                            | By           |
| ------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------ |
| before record | Fixed info height reserves a set height instead of sizing to content | So sibling tiles stay aligned, whether they wrap or have a secondary line or not. | code comment |
| before record | The fixed height values are set as private variables                 | So a theme's own tile info overrides aren't outranked from inside the container.  | code comment |
| before record | The primary line height for wrapping lives on the area card          | It is the only caller that wraps.                                                 | code comment |
| before record | The inline feature is sized on the grid track                        | So it lines up with neighbouring tiles.                                           | code comment |
| before record | The inline feature keeps the icon height                             | Unless the card reserves a row it can fill.                                       | code comment |
| before record | Features below an inline feature use the same column gap             | So both columns sit under the inline feature.                                     | code comment |
