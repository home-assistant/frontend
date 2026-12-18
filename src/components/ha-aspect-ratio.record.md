---
component: Aspect ratio
element: ha-aspect-ratio
code:
  - src/components/ha-aspect-ratio.ts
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

# Aspect ratio

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that keeps its slotted content at an aspect ratio.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Sizes its slotted content to fill a box with the given aspect ratio.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Without an aspect ratio, the slot renders as is.
- `state.2` An invalid ratio falls back to 16:9.

**Behaviour** `[review]`

- `behaviour.1` Mismatch: the ratio is only parsed again when `aspect_ratio` changes, but the property is `aspectRatio`. After the first render, a new ratio keeps the old size.
- `behaviour.2` Mismatch: the ratio box isn't positioned, so the slotted content is placed against the nearest positioned ancestor instead of the box.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that sets the ratio with padding on a wrapper. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
