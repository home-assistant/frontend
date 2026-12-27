---
component: Camera placeholder
element: ha-camera-placeholder
code:
  - src/components/camera/ha-camera-placeholder.ts
figma: "[open]"
related:
  - src/components/ha-svg-icon.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Camera placeholder

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-svg-icon`. Shows a video-off icon in the middle of its box.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The icon is fixed. There is no text.

**Accessibility** `[review]`

- `accessibility.1` The icon has no text alternative, so screen readers get nothing in place of the missing picture.

**Integration** `[review]`

- `integration.1` Rendered by `ha-camera-player`, `ha-camera-stream` and the dashboard's `hui-image`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders one `ha-svg-icon` in the secondary text colour. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
