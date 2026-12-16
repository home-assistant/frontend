---
component: Colour temperature selector
element: ha-selector-color_temp
code:
  - src/components/ha-selector/ha-selector-color-temp.ts
figma: "[open]"
related:
  - src/components/ha-labeled-slider.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Colour temperature selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-labeled-slider`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **slider**: with a thermometer icon and the label as caption.
2. **track**: a colour temperature gradient for the range.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Unit: `mired` (default) or `kelvin`.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` In kelvin, the range comes from the filter entities in the context when they have one, else from the selector, else from defaults.
- `behaviour.2` In mired, the range comes from the selector, including the older mired fields, else from defaults.
- `behaviour.3` The value fires as a number.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `color_temp` selector type.
- `integration.2` Reads the states of the filter entities from context.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-labeled-slider` and sets its background custom property inline to the gradient.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
