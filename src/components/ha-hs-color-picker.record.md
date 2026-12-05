---
component: Hue and saturation colour picker
element: ha-hs-color-picker
code:
  - src/components/ha-hs-color-picker.ts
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

# Hue and saturation colour picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A colour wheel to pick hue and saturation.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **wheel**: a canvas with the colour wheel.
2. **marker**: a circle in the picked colour at the picked position.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Pressed: the marker grows. On touch it grows more and moves up, above the finger.
- `state.2` Disabled: input is ignored.
- `state.3` No value: the marker is hidden.

**Behaviour** `[review]`

- `behaviour.1` Dragging or tapping picks a hue and saturation. While dragging, each move is reported. The value is sent on release or tap.
- `behaviour.2` A cancelled drag puts the marker and value back.
- `behaviour.3` The wheel is drawn again when the brightness or the white channels change. Its colours include the white channels.
- `behaviour.4` Mismatch: the marker colour ignores the colour temperature limits that the wheel uses, so it can differ from the wheel under it.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the wheel has no role, name or keyboard handling, so it only works with a pointer.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with a canvas and an SVG layer. Uses Hammer.js for pan and tap.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                           | Reason                                                                                                | By           |
| ------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------ |
| before record | The position is worked out from the smaller side of the canvas box | The wheel is drawn as a centred square, but the canvas box isn't always square, for example in Safari | code comment |
