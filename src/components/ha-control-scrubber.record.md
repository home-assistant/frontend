---
component: Control scrubber
element: ha-control-scrubber
code:
  - src/components/ha-control-scrubber.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Control scrubber

## 1. Requirements

### Purpose

`[review]`

The control scrubber is a member of the control family. In a regular slider, the handle moves along a fixed track. In a scrubber it is the other way around: a window stays in the middle, and the strip behind it moves. The strip can be wider than the control, so only a part of the range is visible at a time, which helps with precise picks in a small space. The strip can also repeat, for ranges that go round, like hue.

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[review]`

- A setting in a form or on a settings page. That is a slider.

### Anatomy

`[review]`

1. **rail**: the background of the control, a light tint.
2. **strip** (the track): the background that moves under a fixed centre, like a gradient of all hues.
3. **window**: optional frame at the centre that points at the current value.

### Statements

**Function** `[review]`

- `function.1` Sets a value by dragging a track sideways under a fixed centre point.

**Variants** `[review]`

- `variant.1` Wrap: the value wraps around from max to min. The track repeats so it can scroll endlessly.
- `variant.2` Show handle: shows the centre window.
- `variant.3` Round value: the announced value is rounded to a whole number.
- `variant.4` Without wrap, the value stops at the minimum and the maximum.
- `variant.5` By default, the strip is as wide as the control. It can be made wider, so only a part of the range is visible at a time.

**States** `[review]`

- `state.1` Disabled: interaction is blocked and the cursor shows not-allowed.
- `state.2` Pressed: while dragging, the track follows without transition.
- `state.3` Focus visible: a ring around the scrubber.
- `state.4` Focus visible: the ring is in the colour of the control.

**Behaviour** `[review]`

- `behaviour.1` Dragging fires a moving event and, at the end, a changed event. A cancelled drag restores the old value.
- `behaviour.2` A tap or press moves the value towards the side that was tapped.
- `behaviour.3` In wrap mode the track jumps back to the matching copy without animation when it runs out of copies.
- `behaviour.4` Dragging the strip to the left brings a higher value under the window.
- `behaviour.5` A drag only starts after some horizontal movement, so a vertical scroll of the page still works.
- `behaviour.6` A tap brings the tapped point of the strip under the window.
- `behaviour.7` While dragging, the value follows the finger. On release, it snaps to the nearest step.
- `behaviour.8` The strip moves to a new value with a short animation.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Has the slider role with min, max, current value and a formatted value text with unit.
- `accessibility.2` Keyboard: arrow keys move by one step, Page Up and Page Down by a tenth of the range, Home and End to the ends.
- `accessibility.3` Focus is delegated to the inner slider.
- `accessibility.4` Right and Up increase the value. Left and Down decrease it.
- `accessibility.5` Page Up and Page Down move at least one step.
- `accessibility.6` With wrap, End goes to one step before the maximum, because the maximum is the same as the minimum.
- `accessibility.7` A value set with the keyboard is sent when the key is released.
- `accessibility.8` The arrow keys don't swap in a right-to-left language.
- `accessibility.9` The scrubber stays focusable when disabled.
- `accessibility.10` The whole control is the target.
- `accessibility.11` The scrubber is announced with its label.

**Integration** `[review]`

- `integration.1` The light colour feature of the tile card uses it to pick the hue of a light.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that uses Hammer.js for touch and mouse input.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A value in a range that goes round, like hue, where the end meets the start.
- A value with a wide range in a small space, where a control slider would be too coarse.

**Use something else**

- An amount, like brightness or volume: a control slider (`src/components/ha-control-slider.record.md`), where the fill shows how much.
- Forms and settings: a slider (`src/components/ha-slider.record.md`).
- Hue and saturation together: a colour picker (`src/components/ha-hs-color-picker.record.md`).

**Guidelines**

- Give it a label, and a unit when there is one, like degrees for hue. The value has no visible text, so the label and the unit are what screen readers announce.
- Show the window when there is a current value to point at. Hide it when there is none, like the colour of a light that is off or has no colour yet.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                                             | By                |
| ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [Control scrubber](https://contributors.home-assistant.io/design/components/control-scrubber/), contributors site commit `270b5a8` | contributors site |
