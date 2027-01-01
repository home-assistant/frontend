---
component: Hue and saturation colour picker
element: ha-hs-color-picker
code:
  - src/components/ha-hs-color-picker.ts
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

# Hue and saturation colour picker

## 1. Requirements

### Purpose

`[review]`

The colour picker is a round colour wheel to pick a hue and a saturation by eye, like the colour of a light. It is fast and works well with touch.

### Scope

`[review]`

Built on `LitElement`. A colour wheel to pick hue and saturation.

### Out of scope

`[review]`

- Entering an exact colour on its own. The wheel is not precise.

### Anatomy

`[review]`

1. **wheel**: the round canvas with all hues around it, from white in the centre to full colour at the edge.
2. **marker**: a circle filled with the picked colour, at the picked position, with a white outline and a shadow. It is hidden when there is no value.

### Statements

**Function** `[review]`

- `function.1` The angle on the wheel picks the hue. The distance from the centre picks the saturation: white in the centre, full colour at the edge.

**Variants** `[review]`

- `variant.1` The wheel has no variants. Only the way it is drawn changes.
- `variant.2` The wheel draws its colours at full brightness. It can be darkened as a whole to match the brightness people picked.
- `variant.3` Brightness and white channels only change how the wheel looks. The picked value stays a hue and a saturation.

**States** `[review]`

- `state.1` Pressed: the marker grows. On touch it grows more and moves up, above the finger.
- `state.2` Disabled: input is ignored.
- `state.3` No value: the marker is hidden.
- `state.4` Disabled: the wheel looks the same as an enabled one.
- `state.5` The wheel has no hover or focus state.

**Behaviour** `[review]`

- `behaviour.1` Dragging or tapping picks a hue and saturation. While dragging, each move is reported. The value is sent on release or tap.
- `behaviour.2` A cancelled drag puts the marker and value back.
- `behaviour.3` The wheel is drawn again when the brightness or the white channels change. Its colours include the white channels.
- `behaviour.4` Mismatch: the marker colour ignores the colour temperature limits that the wheel uses, so it can differ from the wheel under it.
- `behaviour.5` When the drag ends, the marker animates back to its normal size.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The wheel only reacts to a pointer and has no role or name. The paired input is the way in for keyboard and screen reader users.
- `accessibility.2` The white outline and the shadow keep the marker visible on light and dark parts of the wheel.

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

`[review]`

**When to use**

- Picking a colour by eye, like the colour of a light.

**Use something else**

- Brightness and white channels next to the wheel: a slider (`src/components/ha-slider.record.md`).

**Guidelines**

- When an exact colour matters, offer another way in next to the wheel, like the native colour picker of the browser or the operating system.
- Don't use the wheel on its own for a colour that must be reachable with the keyboard. Pair it with an input that people can reach with the keyboard.

## 5. Decision log

| Date          | Decision                                                                            | Reason                                                                                                                     | By                        |
| ------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| before record | The position is worked out from the smaller side of the canvas box                  | The wheel is drawn as a centred square, but the canvas box isn't always square, for example in Safari                      | code comment              |
| before record | Migrated from the contributors site                                                 | [Color picker](https://contributors.home-assistant.io/design/components/color-picker/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | The wheel is pointer only; the paired input serves keyboard and screen reader users | Design review of #56520                                                                                                    | Matthias (matthiasdebaat) |
