---
component: Control switch
element: ha-control-switch
code:
  - src/components/ha-control-switch.ts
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

# Control switch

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

1. **background**: the track, tinted with the on or off colour.
2. **button**: the thumb, half the track, with the on or off icon.

### Statements

**Function** `[review]`

- `function.1` Toggles between on and off.

**Variants** `[review]`

- `variant.1` Horizontal (default) or vertical.
- `variant.2` Reversed: the on position is at the start instead of the end.
- `variant.3` Mismatch: `vertical` and `reversed` are not reflected, but the styles only check the attributes. Setting them as properties changes behaviour but not the layout.

**States** `[review]`

- `state.1` On: the thumb moves to the other end and both thumb and track use the on colour.
- `state.2` Disabled: dimmed, not-allowed cursor, no interaction.
- `state.3` Hover and focus visible: the track gets stronger.

**Behaviour** `[review]`

- `behaviour.1` Tap toggles. Swiping towards the on or off end sets that state.
- `behaviour.2` Swipe direction follows right-to-left languages and the reversed setting.

**Content** `[review]`

- `content.1` The thumb shows an icon from a path or from the on and off icon slots.

**Accessibility** `[review]`

- `accessibility.1` Has the switch role with `aria-checked`, named by the label.
- `accessibility.2` Space and Enter toggle. The arrow key towards the on end turns it on, the other one turns it off.
- `accessibility.3` When disabled the switch is removed from the tab order.
- `accessibility.4` Mismatch: disabled is not exposed with `aria-disabled`. The `disabled` attribute on the `div` has no meaning.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that uses Hammer.js for swipe and tap input.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
