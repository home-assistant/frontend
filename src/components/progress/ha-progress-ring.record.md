---
component: Progress ring
element: ha-progress-ring
code:
  - src/components/progress/ha-progress-ring.ts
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

# Progress ring

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome progress ring, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Size: `tiny`, `small`, `medium`, `large`. Without a size it is the same as `medium`.

**States**

`[open]`

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The progress bar role, value and label come from Web Awesome.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome `ProgressRing`. It sets the colours from Home Assistant tokens and turns the size into a custom property.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
