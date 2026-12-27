---
component: Home Assistant logo
element: ha-logo-svg
code:
  - src/components/ha-logo-svg.ts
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

# Home Assistant logo

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders the Home Assistant logo as an inline SVG.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` The logo colours are fixed in the SVG and don't follow the theme.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Sized like an icon, with the same icon size custom property.

**Accessibility** `[review]`

- `accessibility.1` The SVG has no title, label or `aria-hidden`, so it is neither named nor hidden for screen readers.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with a fixed SVG.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
