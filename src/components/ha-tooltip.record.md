---
component: Tooltip
element: ha-tooltip
code:
  - src/components/ha-tooltip.ts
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

# Tooltip

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome tooltip, from the Home Assistant fork `@home-assistant/webawesome`.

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

**Behaviour** `[review]`

- `behaviour.1` Shows and hides after a delay. The delays differ from Web Awesome's defaults.
- `behaviour.2` No arrow and no animation by default.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Mismatch: the animation duration falls back to a unitless `0`. CSS times need a unit, so the fallback is invalid.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome tooltip and maps its variables to Home Assistant tokens for colours, font, padding, radius and shadow.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
