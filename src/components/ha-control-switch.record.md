---
component: Control switch
element: ha-control-switch
code:
  - src/components/ha-control-switch.ts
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

# Control switch

## 1. Requirements

### Purpose

`[review]`

A control switch is a big on and off switch, for the main toggle of a device. It reacts to swiping as well as tapping.

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[review]`

- A setting in a form or on a settings page. That is a switch.

### Anatomy

`[review]`

1. **track**: the rounded shape, tinted with the on or off colour.
2. **active part** (the thumb): the knob, half the track, in the on or off colour.
3. **content**: the on or off icon on the knob.

### Statements

**Function** `[review]`

- `function.1` Toggles between on and off.

**Variants** `[review]`

- `variant.1` Horizontal (default) or vertical.
- `variant.2` Reversed: the on position is at the start instead of the end.
- `variant.3` Vertical and reversed change the layout whether they are set as attributes or as properties.

**States** `[review]`

- `state.1` On: the thumb moves to the other end and both thumb and track use the on colour.
- `state.2` Disabled: dimmed, not-allowed cursor, no interaction.
- `state.3` Hover and focus visible: the track gets stronger.
- `state.4` Focus visible: the ring is in the on or off colour of the switch.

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
- `accessibility.5` The arrow keys follow which way the switch is turned and, when it lies flat, the text direction.
- `accessibility.6` The switch keeps a minimum touch area, also when it is drawn smaller.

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

`[review]`

**When to use**

- The main toggle of a device, on a screen whose main job is to change the state of that device.
- A feature of a tile card.

**Use something else**

- Forms and settings: a switch (`src/components/ha-switch.record.md`). A control switch in a settings form looks out of place, and takes far more room than it needs.

**Guidelines**

- Give every control switch a label that names what it turns on and off, like **Light** or **Power**. It shows only an icon, so the label is what screen readers announce.
- In a more-info dialog, stand it upright and reversed, so on is at the top. In a tile card feature, let it lie flat.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                             | By                |
| ------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------- |
| before record | Migrated from the contributors site | [Controls](https://contributors.home-assistant.io/design/components/controls/), contributors site commit `270b5a8` | contributors site |
| 2026-12-15    | Style that never applied fixed      | `vertical` and `reversed` are now reflected, so the layout follows when they are set as properties                 | matthiasdebaat    |
