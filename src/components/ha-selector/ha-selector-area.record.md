---
component: Area selector
element: ha-selector-area
code:
  - src/components/ha-selector/ha-selector-area.ts
figma: "[open]"
related:
  - src/components/ha-area-picker.record.md
  - src/components/ha-areas-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Area selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-area-picker`, or `ha-areas-picker` for more than one area.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single: one area.
- `variant.2` Multiple: a list of areas, reorderable when the selector asks for it.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Device and entity filters from the selector limit the areas shown.
- `behaviour.2` When a filter names an integration, config entries load first and nothing renders until they arrive. A failed load counts as no entries.
- `behaviour.3` When the selector switches between single and multiple, the value is converted to one item or a list and the change is fired.

**Content** `[review]`

- `content.1` Adding a new area from the picker is turned off.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `area` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that picks the single or multiple area picker and builds the filter functions. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
