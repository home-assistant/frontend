---
component: Duration selector
element: ha-selector-duration
code:
  - src/components/ha-selector/ha-selector-duration.ts
figma: "[open]"
related:
  - src/components/ha-duration-input.record.md
  - src/components/ha-select.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Duration selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-duration-input`, with an offset type select in offset mode.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: offset mode only, with an asterisk when required.
2. **offset type**: select with none, before and after, each with an icon.
3. **duration row**: its own label and the duration input, hidden for none.
4. **helper**: optional helper text below.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Mode: `positive` (default), `signed` (also when the selector allows negatives), `offset`.

**States** `[review]`

- `state.1` In offset mode the duration input is always required.

**Behaviour** `[review]`

- `behaviour.1` In offset mode, the offset type follows the sign of the value. Before fires a negative duration.
- `behaviour.2` Picking none fires an empty duration.
- `behaviour.3` The value is normalised to the units the selector turns on.
- `behaviour.4` Validity comes from the duration input.

**Content** `[review]`

- `content.1` Days and milliseconds are off by default, seconds are on.

**Accessibility** `[review]`

- `accessibility.1` In offset mode the inputs are a group named by the label, and the duration row is a group named by its own label.
- `accessibility.2` The offset select gets the label as its accessible name.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `duration` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-duration-input` directly, or with `ha-select` in offset mode. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
