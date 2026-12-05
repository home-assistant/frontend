---
component: Control scrubber
element: ha-control-scrubber
code:
  - src/components/ha-control-scrubber.ts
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

# Control scrubber

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **rail**: the background.
2. **track**: the strip that moves under a fixed centre.
3. **window**: optional frame at the centre that marks the value.

### Statements

**Function** `[review]`

- `function.1` Sets a value by dragging a track sideways under a fixed centre point.

**Variants** `[review]`

- `variant.1` Wrap: the value wraps around from max to min. The track repeats so it can scroll endlessly.
- `variant.2` Show handle: shows the centre window.
- `variant.3` Round value: the announced value is rounded to a whole number.

**States** `[review]`

- `state.1` Disabled: interaction is blocked and the cursor shows not-allowed.
- `state.2` Pressed: while dragging, the track follows without transition.
- `state.3` Focus visible: a ring around the scrubber.

**Behaviour** `[review]`

- `behaviour.1` Dragging fires a moving event and, at the end, a changed event. A cancelled drag restores the old value.
- `behaviour.2` A tap or press moves the value towards the side that was tapped.
- `behaviour.3` In wrap mode the track jumps back to the matching copy without animation when it runs out of copies.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Has the slider role with min, max, current value and a formatted value text with unit.
- `accessibility.2` Keyboard: arrow keys move by one step, Page Up and Page Down by a tenth of the range, Home and End to the ends.
- `accessibility.3` Focus is delegated to the inner slider.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that uses Hammer.js for touch and mouse input.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
