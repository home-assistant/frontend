---
component: Control circular slider
element: ha-control-circular-slider
code:
  - src/components/ha-control-circular-slider.ts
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

# Control circular slider

## 1. Requirements

### Purpose

`[review]`

A control circular slider is a round dial, open at the bottom, for a target value like a temperature or humidity. It can also show the current value as a small dot on the track, so people see where they are and where they are going.

### Scope

`[review]`

Built on `LitElement`. Draws an SVG arc slider.

### Out of scope

`[review]`

- A setting in a form or on a settings page. That is a slider.

### Anatomy

`[review]`

1. **track**: the background arc.
2. **coloured arc**: the range from the start or end to the target.
3. **active arc**: the focusable slider, between the current value and the target.
4. **target**: the handle at the target value.
5. **current**: a marker for the current value, separate from the target.

### Statements

**Function** `[review]`

- `function.1` Sets one value, or a low and a high value in dual mode, on an open circular arc.

**Variants** `[review]`

- `variant.1` Mode: `start`, `end` or `full`. Sets which end of the arc the fill grows from.
- `variant.2` Dual: two handles, low and high, each with its own colour.

**States** `[review]`

- `state.1` Disabled: no arcs or handles are drawn and interaction is blocked.
- `state.2` Read only: interaction is blocked but the arcs stay visible.
- `state.3` Inactive: the coloured arcs are hidden.
- `state.4` Pressed: while dragging, position transitions are turned off.
- `state.5` Focus visible: the active arc gets thicker.
- `state.6` Disabled: the track and the current value marker stay visible.

**Behaviour** `[review]`

- `behaviour.1` Tap, press or drag picks the nearest handle in dual mode.
- `behaviour.2` In dual mode a handle pushes the other one along and lets it return if the drag comes back.
- `behaviour.3` Fires changing events while moving and a changed event at the end, separately for value, low and high.
- `behaviour.4` With prevent-interaction-on-scroll on a touch device, only the handle reacts, and only after a short press.
- `behaviour.5` Values snap to the step and stay within min and max.
- `behaviour.6` Mismatch: after a tap or drag the code tries to focus the slider with the id `#slider`, which never matches, so focus does not move.

**Content** `[review]`

- `content.1` The dial itself shows no text.

**Accessibility** `[review]`

- `accessibility.1` Each active arc has the slider role with min, max, current value and an optional formatted value text.
- `accessibility.2` Keyboard: arrow keys move by one step, Page Up and Page Down by a tenth of the range, Home and End to the ends.
- `accessibility.3` Low and high handles can have their own accessible names, falling back to the label.
- `accessibility.4` Mismatch: the key handler only checks disabled, so a read-only slider can still be changed with the keyboard.
- `accessibility.5` When disabled, the slider stays in the accessibility tree as a disabled slider with its value, and leaves the tab order.
- `accessibility.6` The arrow keys don't swap in a right-to-left language.
- `accessibility.7` The area that reacts to a pointer reaches beyond the track.

**Integration** `[review]`

- `integration.1` In the more-info dialogs, the target and current value are printed in the middle of the dial by the surrounding component.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that draws an SVG and uses Hammer.js for touch and mouse input.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A target value of a device, like a temperature or humidity, on a screen whose main job is to change the state of that device.

**Use something else**

- Forms and settings: a slider (`src/components/ha-slider.record.md`). A control circular slider in a settings form looks out of place, and takes far more room than it needs.

**Guidelines**

- Give every control circular slider a label that names the target value, like **Target temperature**. In the dual version, name the two handles, like **Heat to** and **Cool to**. The dial shows no text, so the label is what screen readers announce.
- Pick the mode by direction, like the thermostat does: fill from the start when heating, from the end when cooling, and the whole track when the direction doesn't matter.
- Use the dual version for a range, like heating and cooling at once.
- Use the inactive state for a device that is off.

## 5. Decision log

| Date          | Decision                                                                                         | Reason                                                                                                               | By                        |
| ------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| before record | After snapping to the step, the value is clamped again                                           | Rounding to the step can go past min or max when they are not multiples of the step                                  | code comment              |
| before record | The handle uses a circle element for interaction, not the arc path                               | Safari handles pointer events on dashed strokes poorly                                                               | code comment              |
| before record | A pushed handle remembers where it was                                                           | So it can return there if the drag comes back                                                                        | code comment              |
| before record | Migrated from the contributors site                                                              | [Controls](https://contributors.home-assistant.io/design/components/controls/), contributors site commit `270b5a8`   | contributors site         |
| 2026-12-05    | The high handle is named by the high label, falling back to the label, as `accessibility.3` says | Design review of #56520: the code is the source of truth                                                             | Matthias (matthiasdebaat) |
| 2026-12-16    | A disabled slider stays a disabled slider for assistive technology                               | People who use a screen reader should hear that the slider is there and disabled, not find nothing. Agreed on Slack. | bramkragten               |
