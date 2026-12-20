---
component: Floor selector
element: ha-selector-floor
code:
  - src/components/ha-selector/ha-selector-floor.ts
figma: "[open]"
related:
  - src/components/ha-floor-picker.record.md
  - src/components/ha-floors-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Floor selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-floor-picker`, or `ha-floors-picker` for more than one floor. Same structure as `ha-selector-area`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single: one floor.
- `variant.2` Multiple: a list of floors.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Device and entity filters from the selector limit the floors shown.
- `behaviour.2` When a filter names an integration, config entries load first and nothing renders until they arrive. A failed load counts as no entries.
- `behaviour.3` When the selector switches between single and multiple, the value is converted to one item or a list and the change is fired.

**Content** `[review]`

- `content.1` Adding a new floor from the picker is turned off.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `floor` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that picks the single or multiple floor picker and builds the filter functions. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
