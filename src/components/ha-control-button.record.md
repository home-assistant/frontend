---
component: Control button
element: ha-control-button
code:
  - src/components/ha-control-button.ts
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

# Control button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders a native `<button>`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **button**: the native button with a tinted background layer.
2. **content**: the default slot, usually an icon or short text.
3. **ripple**: an `ha-ripple` for press feedback.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: no interaction, disabled colours and a not-allowed cursor. The ripple is turned off.
- `state.2` Focus visible: a ring around the button.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Slotted content does not receive pointer events.

**Accessibility** `[review]`

- `accessibility.1` The label is set as both `aria-label` and `title` on the inner button.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders a native button and `ha-ripple`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                           | Reason                                                | By           |
| ------------- | ---------------------------------- | ----------------------------------------------------- | ------------ |
| before record | The button sets a stacking context | So Safari clips the background to the rounded corners | code comment |
