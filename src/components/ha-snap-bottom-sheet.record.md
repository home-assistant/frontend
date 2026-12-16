---
component: Snap bottom sheet
element: ha-snap-bottom-sheet
code:
  - src/components/ha-snap-bottom-sheet.ts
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

# Snap bottom sheet

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` with its own sheet and backdrop. It does not block the page behind it.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **backdrop**: a scrim that fades in as the sheet rises from half to full height.
2. **sheet**: the panel that slides up from the bottom of the screen.
3. **handle**: a grab bar at the top of the sheet.
4. **content**: the default slot.

### Statements

**Function** `[review]`

- `function.1` The sheet rests at one of three stops: collapsed, half or full height.
- `function.2` When a drag ends, it snaps to the nearest stop, or to the next stop in the direction of a quick swipe.
- `function.3` Only `closeSheet` closes it, unless it is dismissable.

**Variants** `[review]`

- `variant.1` Dismissable: a drag that pulls the sheet below its lowest stop closes it, with a downward swipe or once it is almost off screen.
- `variant.2` Collapsed stop: only exists when `minHeight` is set. Without it the sheet does not collapse.

**States** `[review]`

- `state.1` Shown: the sheet slides in after the first render and slides out before it closes.
- `state.2` Full: the backdrop is shown and takes clicks.
- `state.3` Dragging: the sheet follows the pointer and the backdrop opacity follows the drag height.

**Behaviour** `[review]`

- `behaviour.1` The handle drags with a mouse or a finger.
- `behaviour.2` On touch the whole sheet drags too, until it is at full height. Then the content scrolls, and pulling down from the top brings the sheet down again.
- `behaviour.3` A touch first has to move a little before its direction decides whether it drags the sheet or scrolls the content. Sideways moves stay with the content.
- `behaviour.4` Touches inside a dialog, an open popover or a swipe-locked area inside the content are left alone.
- `behaviour.5` A tap on the backdrop brings the sheet back to half height.
- `behaviour.6` The half and full heights follow the viewport, for example on rotation.
- `behaviour.7` It reports its height to the host once it settles at a new height, not on every frame.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The sheet has `role="region"` and takes its accessible name from `label`.
- `accessibility.2` The handle is a plain element. It is not focusable and has no keyboard handling, so the stops can only be changed by pointer or by the host.

**Integration** `[review]`

- `integration.1` Uses the popover top layer when the browser supports it, so it sits above the toolbar.
- `integration.2` Used by the automation editor sidebar and the dashboard map overview card.
- `integration.3` The sheet has an upward shadow, hard-coded.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that shows a backdrop and a sheet as manual popovers, with its own drag and snap logic on top of `SwipeGestureRecognizer`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                      | Reason                                                                                                                                                                                                      | By             |
| ------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | A touch must move a small distance before it starts anything                  | Its direction decides whether it drags the sheet, scrolls the content or is a tap                                                                                                                           | code comment   |
| before record | Dialogs and menus opened inside the content are skipped by the touch handling | They handle their own swipes                                                                                                                                                                                | code comment   |
| before record | The popovers are shown again when the element is connected again              | Leaving the page, for example with a cached dashboard view, takes the sheet out of the top layer, and the host may have dropped its height                                                                  | code comment   |
| before record | The backdrop is shown before the sheet                                        | So the sheet stacks above it                                                                                                                                                                                | code comment   |
| before record | The height is reported only once the sheet settles                            | Hosts lay out around the sheet and should not do that on every frame                                                                                                                                        | code comment   |
| before record | A previous touch is ended at the start of a new one                           | It never ended if its target was removed                                                                                                                                                                    | code comment   |
| before record | The handle's grab area reaches over the content below it                      | To make the handle easier to grab                                                                                                                                                                           | code comment   |
| 2026-12-08    | Upward shadow kept, unused token line removed                                 | A sheet that comes up from the bottom needs its shadow above it. A token for surfaces at the bottom of the screen follows with the new visual design. [More](#upward-shadow-kept-unused-token-line-removed) | matthiasdebaat |

### Upward shadow kept, unused token line removed

- **Why:** a sheet that comes up from the bottom needs its shadow above it. Theme shadows fall downward.
- **Considered:** the theme shadow token, and a new token for surfaces at the bottom of the screen.
- **Gave up:** themes can't change the sheet's shadow.
- **Reopen when:** the new visual design has a token for surfaces at the bottom of the screen.
