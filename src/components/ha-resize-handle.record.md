---
component: Resize handle
element: ha-resize-handle
code:
  - src/components/ha-resize-handle.ts
figma: "[open]"
related:
  - src/components/ha-dropdown.record.md
  - src/components/ha-split-panel.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Resize handle

## 1. Requirements

### Purpose

`[open]`

A shared, accessible resize bar for dragging and menu-driven resizing across split panels, data table columns, and other resizable surfaces.

### Scope

`[review]`

Built on `LitElement` and `ha-dropdown`.

### Out of scope

`[open]`

Storing or applying sizes; the parent component owns its layout, limits and persistence.

### Anatomy

`[review]`

1. **handle**: the focusable separator and pointer hit area.
2. **line**: the visible bar (and centred grip pill in divider appearance).
3. **resize menu** `[open]`: a `ha-dropdown` of parameterised actions anchored inside the handle.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` `[open]` Orientation: vertical bar (moves left and right, default) or horizontal bar (moves up and down).
- `variant.2` `[open]` Appearance: subtle (hidden until revealed, hovered, focused, dragged or on touch) or divider (full-length bar with a centred grip pill).

**States** `[review]`

- `state.1` `[open]` Hover, keyboard focus, dragging and menu open: the bar takes the primary colour and is fully visible. Hover applies only on devices that support hover.
- `state.2` `[open]` Disabled: not focusable, no hover or focus colour, and pointer events are ignored. Disabling closes any open menu and cancels an active drag.

**Behaviour** `[review]`

- `behaviour.1` `[open]` Dragging past a small movement threshold reports pointer deltas (both screen-space and inline RTL-aware). Pressing Esc cancels the drag without firing a click underneath.
- `behaviour.2` `[open]` Pressing without dragging opens the parameterised menu (including any extra items slotted into `menu-top` or `menu-bottom`). Pressing the handle while its menu is open closes it without reopening, while dragging from that press still resizes.
- `behaviour.3` `[open]` Menu items marked to stay open keep the menu open for repeated presses; other items close it.
- `behaviour.4` `[open]` When a double-click action is set, double-clicking triggers it and mouse single-clicks wait briefly so a double-click does not open the menu. Touch opens the menu at once. Clicking elsewhere cancels a pending menu.
- `behaviour.5` `[open]` Interactive controls slotted inside the handle (such as a layout toggle button) handle their own clicks and keys without dragging or opening the menu.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` `[open]` The handle is a focusable `role="separator"` with `aria-orientation`, accessible name, and optional value range (`aria-valuemin`, `aria-valuemax`, `aria-valuenow`).
- `accessibility.2` `[open]` Arrow keys step in the bar's direction (larger with Shift), Home and End jump to the ends, and Enter or Space opens the menu, as does a click with no press before it, such as a screen reader's. While the menu is open, IJKL (J/L on a vertical bar, I/K on a horizontal bar, Shift for larger steps) and ArrowLeft/ArrowRight (or Shift+ArrowUp/ArrowDown) step live with the menu following the bar, and 0 resets when a reset action is present, keeping ArrowUp/ArrowDown free for menu navigation.
- `accessibility.3` `[open]` The menu anchors to an `aria-hidden` element inside the handle so menu ARIA attributes stay off the separator. When the menu closes, focus returns to the handle unless focus moved to another control. Items slotted into the menu, even through another component's slot, count as inside it.
- `accessibility.4` `[open]` The menu provides a single-pointer alternative to dragging (WCAG 2.2, 2.5.7 Dragging Movements), and the hit area meets the minimum target size (2.5.8 Target Size).

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Uses `delegatesFocus: true` so focusing the host focuses the inner separator.
- Renders `ha-dropdown` lazily on first open, so tables with many handles pay no dropdown cost until a handle is pressed.
- With `anchor-at-pointer`, moves the anchor to the pointer's cross-axis coordinate on click (or the midpoint on keyboard open) so long dividers open the menu where pressed.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                   | Reason                                                                                                                | By   |
| ---------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---- |
| 2026-12-15 | One shared `ha-resize-handle` component for bars and menus | Standardises grabbable bars, pointer capture, keyboard controls and accessible menus across split panels and tables   | user |
| 2026-12-15 | Menu items are parameterised by each caller                | Split panels use Move left/right (up/down) and Reset size, while table columns use Wider/Narrower/Fit/Reset/Reset all | user |
