---
component: Switch
element: ha-switch
code:
  - src/components/ha-switch.ts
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

# Switch

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome switch, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **track**: the switch background.
2. **thumb**: the knob that moves between off and on.
3. **label**: optional slotted text. Hidden when the switch has no content.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Checked: the track and thumb use the primary fill.
- `state.2` Hover and keyboard focus use the same hover colours.
- `state.3` Focus: a focus ring around the track, not the thumb.
- `state.4` Disabled: only the control is dimmed and the label uses the disabled text colour.
- `state.5` Required: a marker after the label.
- `state.6` Mismatch: the JSDoc and the code give different defaults for the disabled opacity.

**Behaviour** `[review]`

- `behaviour.1` Haptic: vibrates lightly on change. Only for switches whose new value applies right away, not when a save is needed.

**Content** `[review]`

- `content.1` A label that wraps to more lines grows the host.

**Accessibility** `[review]`

- `accessibility.1` The touch target is larger than the visible switch.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome switch and maps its variables to Home Assistant tokens for size, colours and the required marker.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                       | Reason                                           | By           |
| ------------- | ------------------------------ | ------------------------------------------------ | ------------ |
| before record | The label has a minimum height | So a wrapping or multi-line label grows the host | code comment |
| before record | Disabled dims only the control | So a slotted label stays legible                 | code comment |
