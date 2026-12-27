---
component: RGB colour selector
element: ha-selector-color_rgb
code:
  - src/components/ha-selector/ha-selector-color-rgb.ts
figma: "[open]"
related:
  - src/components/input/ha-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# RGB colour selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-input`. Uses it as a colour input.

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

- `behaviour.1` The value is a list of red, green and blue. It is converted to hex for the input and back on change.
- `behaviour.2` The change fires when the input commits, not on every input.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `color_rgb` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-input` with type colour. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
