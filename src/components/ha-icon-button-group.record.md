---
component: Icon button group
element: ha-icon-button-group
code:
  - src/components/ha-icon-button-group.ts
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

# Icon button group

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A rounded track for icon buttons, with a thumb that slides to the selected toggle.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **track**: the host, a rounded row.
2. **thumb**: a circle behind the selected `ha-icon-button-toggle`.
3. **buttons**: the default slot.
4. **separator**: slotted elements with the `separator` class.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Border only: the thumb is a ring when the selected toggle has `border-only`.

**States** `[review]`

- `state.1` The thumb only shows when an enabled toggle is selected.

**Behaviour** `[review]`

- `behaviour.1` The thumb slides from one selected toggle to the next. When it appears, it fades in at its place instead of sliding.
- `behaviour.2` It watches the selected and disabled attributes of the slotted buttons.
- `behaviour.3` Slotted toggles don't draw their own selected circle.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The group sets no role, so it isn't announced as a group.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that uses `@lit-labs/motion` to animate the thumb and a mutation observer to follow the toggles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                      | Reason                                                         | By           |
| ------------- | ------------------------------------------------------------- | -------------------------------------------------------------- | ------------ |
| before record | The selected circle is drawn by the group                     | So it can slide between toggles                                | code comment |
| before record | An appearing thumb only fades in                              | Instead of also sliding from where it was last visible         | code comment |
| before record | The thumb is positioned on the next frame after a slot change | Positions are only valid once the slotted buttons are laid out | code comment |
