---
component: QR code
element: ha-qr-code
code:
  - src/components/ha-qr-code.ts
figma: "[open]"
related:
  - src/components/ha-alert.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# QR code

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Draws a QR code on a canvas.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Draws the data as a QR code with the given error correction level, size, scale, margin and mask pattern.
- `function.2` Can draw an image in the centre.

**Variants** `[review]`

- `variant.1` Error correction level: `low`, `medium` (default), `quartile`, `high`.

**States** `[review]`

- `state.1` Renders nothing without data.
- `state.2` Error: shows an `ha-alert` with the error message when the code can't be drawn.

**Behaviour** `[review]`

- `behaviour.1` Uses the theme's text and card background colours. When they are missing or don't contrast enough, the foreground is changed to one that contrasts with the background.
- `behaviour.2` Mismatch: the code picks a higher error correction level when there is a centre image, but only when no level is set. The level defaults to `medium`, so this never happens.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The canvas has no role or accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that uses the `qrcode` library to draw on a canvas.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                            | Reason                                                                 | By           |
| ------------- | --------------------------------------------------- | ---------------------------------------------------------------------- | ------------ |
| before record | The foreground is replaced when contrast is too low | Otherwise the QR code could be unscannable, for example white on white | code comment |
