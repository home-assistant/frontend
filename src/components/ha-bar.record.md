---
component: Bar
element: ha-bar
code:
  - src/components/ha-bar.ts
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

# Bar

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that draws a horizontal bar in SVG.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **track**: the full-width background.
2. **value**: the filled part, from the start.

### Statements

**Function** `[review]`

- `function.1` Shows a value between a minimum and a maximum as a filled bar.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Values outside the range are clamped to it.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` No role and no value are exposed to assistive technology.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders an SVG with two rectangles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
