---
component: Entity marker
element: ha-entity-marker
code:
  - src/components/map/ha-entity-marker.ts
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

# Entity marker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A framed avatar for an entity on `ha-map`, also used inside cluster bubbles.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **marker**: the frame. Exposed as a CSS part.
2. **picture**: the entity picture inside the frame. Exposed as a CSS part.
3. **content**: the state icon, or the name text with an optional unit, when there is no picture.
4. **tail and dot**: only when floating, a pointer and a dot below the frame.

### Statements

**Function** `[review]`

- `function.1` Shows one entity on a map and opens its more info dialog when activated.

**Variants** `[review]`

- `variant.1` Content: picture, state icon or text, in that order.
- `variant.2` Floating: the frame hangs above a dot, with a tail between.
- `variant.3` `[open]` Text: the frame widens to fit its label, up to three times its size. A longer label ends in an ellipsis.

**States** `[review]`

- `state.1` Selected: the frame grows. When not floating it gets a ring in the entity's colour. When floating, the dot shows.

**Behaviour** `[review]`

- `behaviour.1` Click, Enter or Space opens the more info dialog for the entity, and the click doesn't reach the map.
- `behaviour.2` When floating, only the frame and tail take pointer events.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The component sets no role or name itself. The map engines make it a focusable button.
- `accessibility.2` The picture is a background image, so it has no text alternative of its own.

**Integration** `[review]`

- `integration.1` Exports its sizing helpers for `ha-map`, which places floating markers with them.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-state-icon` or text in a frame.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                        | Reason                                              | By           |
| ------------- | ----------------------------------------------- | --------------------------------------------------- | ------------ |
| before record | Keydown is handled on the host                  | The map engines make the marker a focusable button. | code comment |
| before record | A floating pin has one shadow for the whole pin | So the frame doesn't cast a shadow onto the tail.   | code comment |
| before record | A floating selected marker has no ring          | The accuracy circle carries the colour instead.     | code comment |
