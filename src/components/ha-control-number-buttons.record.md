---
component: Control number buttons
element: ha-control-number-buttons
code:
  - src/components/ha-control-number-buttons.ts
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

# Control number buttons

## 1. Requirements

### Purpose

`[review]`

Control number buttons show a value with a minus and a plus button, for small, precise steps. They belong to the control family: large, touch-friendly controls for operating a device by hand, with a finger as much as with a mouse.

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[review]`

- A number in a form or on a settings page. That is a number input.

### Anatomy

`[review]`

1. **value**: the formatted number with an optional unit, focusable.
2. **minus button**: decreases the value, at the start.
3. **plus button**: increases the value, at the end.
4. **track**: the rounded shape behind the value, with a light tint.

### Statements

**Function** `[review]`

- `function.1` Changes a number in steps with minus and plus buttons or the keyboard.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: both buttons are disabled and the value is removed from the tab order.
- `state.2` The minus button is disabled at the minimum and the plus button at the maximum.
- `state.3` Focus visible: a ring around the value.
- `state.4` Disabled: the text turns to the disabled colour, and the minus and plus buttons are dimmed.
- `state.5` Focus visible: the ring is in the secondary text colour.

**Behaviour** `[review]`

- `behaviour.1` Values snap to the step and stay within min and max when they are set.
- `behaviour.2` Each button press gives light haptic feedback and moves focus to the value.
- `behaviour.3` Every key press that is handled fires a change event, even when the value did not change.

**Content** `[review]`

- `content.1` The number is formatted for the locale. The unit uses the locale's spacing.
- `content.2` The unit is hidden when the component is narrow.

**Accessibility** `[review]`

- `accessibility.1` The value has the spinbutton role with current value, value text, min and max.
- `accessibility.2` The buttons are not in the tab order. Their names are localised.
- `accessibility.3` Keyboard: arrow keys change by one step, Page Up and Page Down by a tenth of the range, Home and End go to min and max.
- `accessibility.4` Mismatch: the value element gets a `disabled` attribute, which has no meaning on a `div`. No `aria-disabled` is set.
- `accessibility.5` The arrow keys don't swap in a right-to-left language.
- `accessibility.6` The value is named by the label.

**Integration** `[review]`

- `integration.1` Its height comes from the dashboard feature height variable.
- `integration.2` The target temperature feature of the tile card uses it.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders a spinbutton and two native buttons with `ha-ripple`.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A value that people adjust by a step or two, rather than jumping across the range, like a target temperature.
- A feature of a tile card.

**Use something else**

- Jumping across the range: a control slider (`src/components/ha-control-slider.record.md`).
- A number in a form or on a settings page: a number input, an input (`src/components/input/ha-input.record.md`) with the number type.

**Guidelines**

- Give the number buttons a label that names the value, like **Target temperature**. The label is what screen readers announce.

## 5. Decision log

| Date          | Decision                                                                  | Reason                                                                                                             | By                        |
| ------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| before record | After snapping to the step, the value is clamped                          | When the step does not divide the range evenly, snapping alone rounds past the bounds                              | code comment              |
| before record | The value element sets a stacking context                                 | So Safari clips the background to the rounded corners                                                              | code comment              |
| before record | Migrated from the contributors site                                       | [Controls](https://contributors.home-assistant.io/design/components/controls/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | The minus and plus button names are translated, as `accessibility.2` says | Design review of #56520: the code is the source of truth                                                           | Matthias (matthiasdebaat) |
