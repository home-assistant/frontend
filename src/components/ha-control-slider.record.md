---
component: Control slider
element: ha-control-slider
code:
  - src/components/ha-control-slider.ts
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

# Control slider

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

1. **track background**: the empty track.
2. **background slot**: optional content behind the bar, like a colour gradient.
3. **bar**: the filled part, with an optional handle line.
4. **cursor**: a single marker instead of a bar, in cursor mode.
5. **tooltip**: the formatted value, hidden from assistive tech.

### Statements

**Function** `[review]`

- `function.1` Sets a value by dragging, tapping or with the keyboard.

**Variants** `[review]`

- `variant.1` Mode: `start` (default), `end` or `cursor`. Start and end set where the bar grows from. Cursor shows a marker only.
- `variant.2` Horizontal (default) or vertical.
- `variant.3` Inverted: flips the direction.
- `variant.4` Show handle: shows a handle line at the end of the bar.
- `variant.5` Tooltip mode: `never`, `always` or `interaction` (default).
- `variant.6` Tooltip position: `top`, `bottom`, `left` or `right`. Defaults to top, or left when vertical.
- `variant.7` Round value: the shown and announced value is rounded to a whole number. The handle still snaps to the step.

**States** `[review]`

- `state.1` Pressed: while dragging, the bar follows without transition.
- `state.2` Focus visible: a ring around the slider.
- `state.3` No value: the value is announced as unknown. In cursor mode the cursor is hidden.
- `state.4` Mismatch: the disabled cursor style uses `:host(:disabled)`, which never matches this element. The style has no effect.

**Behaviour** `[review]`

- `behaviour.1` Dragging fires a moving event and, at the end, a changed event. A cancelled drag restores the old value.
- `behaviour.2` A tap jumps to the tapped position.
- `behaviour.3` In interaction mode the tooltip shows while dragging or using the keyboard and hides shortly after.
- `behaviour.4` In right-to-left languages a horizontal slider is mirrored and the left and right arrow keys swap.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The inner slider has the slider role with min, max, current value, orientation and a formatted value text with unit.
- `accessibility.2` Keyboard: arrow keys move by one step, Page Up and Page Down by a tenth of the range, Home and End to the ends.
- `accessibility.3` Focus is delegated to the inner slider.
- `accessibility.4` Mismatch: the key handler does not check disabled, so a disabled slider can still be changed with the keyboard. It also stays in the tab order without `aria-disabled`.
- `accessibility.5` Mismatch: the value attributes are set both on the inner slider and on the host, which has no role.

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

| Date          | Decision                                                        | Reason                                                                                        | By           |
| ------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------ |
| before record | After snapping to the step, the value is clamped                | When the step does not divide the range evenly, snapping alone rounds past the bounds         | code comment |
| before record | An unknown value removes the current value attribute            | So it is not announced as the minimum                                                         | code comment |
| before record | Only a horizontal slider is mirrored in right-to-left languages | A vertical slider always fills bottom to top, so flipping it would turn the value upside down | code comment |
| before record | Round value exists                                              | For fractional steps like fan speeds, so the value does not show as a fractional percentage   | code comment |
