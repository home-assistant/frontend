---
component: Gauge
element: ha-gauge
code:
  - src/components/ha-gauge.ts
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

# Gauge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A half-circle gauge drawn in SVG, with the value as text.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **track**: the background arc.
2. **levels**: optional coloured segments of the arc.
3. **value arc or needle**: shows the value on the arc.
4. **value text**: the value and unit, or the label of the current level.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Value arc (default): fills the arc up to the value.
- `variant.2` Needle: a needle points at the value.
- `variant.3` Levels: the arc is split into coloured segments. When the first level doesn't start at the minimum, a segment in the info colour is added from the minimum.

**States** `[review]`

- `state.1` When the current level has a label, the label replaces the value and unit.

**Behaviour** `[review]`

- `behaviour.1` The arc and needle animate to the value after the first render, and on each change.
- `behaviour.2` The value text scales to fit its box. It is measured again when the gauge gets a layout box, for example when a hidden section is shown.

**Content** `[review]`

- `content.1` The value is formatted for the locale. A percent unit follows the locale's spacing rule.
- `content.2` The value text is always laid out left to right.

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the gauge has no role and no ARIA value attributes, so assistive technology only gets the SVG text.

**Integration** `[review]`

- `integration.1` Only used by dashboard gauge cards and energy gauge cards.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders SVG and uses a `ResizeController` to measure the value text again.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                         | Reason                                                                                        | By           |
| ------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------ |
| before record | The text is measured again when the gauge gets a layout box      | Nothing else re-renders the gauge when a section hidden by a visibility condition is revealed | code comment |
| before record | An empty text box keeps the last good view box and retries later | A view box without width or height would hide the label                                       | code comment |
| before record | The host is a block element                                      | An inline element never reports a size to a resize observer                                   | code comment |
