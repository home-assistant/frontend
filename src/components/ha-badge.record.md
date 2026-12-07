---
component: Badge
element: ha-badge
code:
  - src/components/ha-badge.ts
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

# Badge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` with a card-styled pill, an `ha-ripple` and slots.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **container**: the pill with the card background and border.
2. **icon**: the `icon` slot. A slotted image is cropped to the badge shape.
3. **label**: optional small text above the content.
4. **content**: the default slot.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Type: `badge` (default) or `button`.
- `variant.2` Icon only: no label or content, no padding.

**States** `[review]`

- `state.1` Button: focusable, with a ripple on hover and press.
- `state.2` Focus visible: the border and a ring take the badge colour.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` As a button it has the `button` role.
- `accessibility.2` An icon-only button takes its accessible name from the accessible label.
- `accessibility.3` Mismatch: as a button it is focusable with the `button` role, but it handles no Enter or Space key, so keyboard activation depends on the caller.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-ripple` and slots. It reads the card theme variables.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                    | Reason                                                               | By           |
| ------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------ |
| before record | The corners of a slotted picture follow the badge corners, slightly smaller | The picture sits inside the badge, so the two shapes stay concentric | code comment |
