---
component: Split panel
element: ha-split-panel
code:
  - src/components/ha-split-panel.ts
figma: "[open]"
related:
  - src/components/ha-resize-handle.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Split panel

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome split panel, from the Home Assistant fork `@home-assistant/webawesome`, using `ha-resize-handle` for its divider.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **divider**: the `ha-resize-handle` bar between the two panels.
2. **grip**: a small pill on the divider that shows it can be dragged.
3. **resize menu** `[open]`: the menu opened by pressing the divider without dragging, or with Enter or Space.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Orientation: horizontal (default) or vertical. In vertical orientation the grip lies flat.

**States** `[review]`

- `state.1` Hover, keyboard focus, dragging and menu open: the divider takes the primary colour and the grip is fully visible. Hover is only shown on devices that support hover.
- `state.2` Disabled: no hover or focus colour, not focusable, and pointer events are ignored.

**Behaviour** `[review]`

- `behaviour.1` `[open]` Dragging the divider resizes the two panels, respecting snap points when configured. Pressing Esc during a drag restores the position from before the drag.
- `behaviour.2` `[open]` Pressing the divider without dragging, or pressing Enter or Space while it has focus, opens the resize menu at the press point (or centred from the keyboard): Move left and Move right (Move up and Move down when vertical), Reset size when a default position is set, and any extra items slotted into `menu-top` or `menu-bottom`.
- `behaviour.3` `[open]` Move actions and Reset size move the divider at once and start from the drawn divider position, so clamped panels move on the first press. Move actions keep the menu open for repeated presses while it follows the divider. Reset size closes it.
- `behaviour.4` `[open]` When a default position is set, double-clicking the divider resets the split to that position.
- `behaviour.5` `[open]` Interactive controls slotted into the divider (such as an orientation toggle) handle their own presses without dragging or opening the resize menu.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The divider is a focusable `ha-resize-handle` separator with arrow-key resizing (larger with Shift), Home and End to jump to the ends, Enter or Space to open the resize menu, and a localised accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome split panel for grid sizing and `wa-reposition`, replacing its divider markup with `ha-resize-handle` (`appearance="divider"`, `anchor-at-pointer`).
- Maps `--ha-split-panel-divider-hit-area` and `--ha-split-panel-grip-display` onto `ha-resize-handle` custom properties.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                      | Reason                                                                                             | By           |
| ------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------ |
| before record | The divider has a grip                                        | So it reads as draggable                                                                           | code comment |
| before record | The grip can be hidden with a custom property                 | Consumers that slot their own divider handle don't need it                                         | code comment |
| 2026-12-15    | Use `ha-resize-handle` with Move left/right (up/down) + Reset | Standardises grabbable bars and gives split panels a single-pointer accessible alternative to drag | user         |
