---
component: Chart tooltip marker
element: ha-chart-tooltip-marker
code:
  - src/components/chart/ha-chart-tooltip-marker.ts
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

# Chart tooltip marker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A coloured dot for chart tooltips. It renders no content.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Colour: set by the caller and applied to the host's background.
- `variant.2` Right to left: sets the host's text direction.

**States**

`[open]`

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` It has no text, so the colour isn't announced.

**Integration** `[review]`

- `integration.1` Used in the tooltips of the charts in `components/chart/`, some energy cards and the Z-Wave network page.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that sets its own background colour. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
