---
component: Statistic selector
element: ha-selector-statistic
code:
  - src/components/ha-selector/ha-selector-statistic.ts
figma: "[open]"
related:
  - src/components/entity/ha-statistic-picker.record.md
  - src/components/entity/ha-statistics-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Statistic selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-statistic-picker`, or `ha-statistics-picker` for more than one statistic.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single: one statistic, with custom entities allowed.
- `variant.2` Multiple: a plain label above a list of statistics.

**States**

`[open]`

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` In multiple mode the label is a plain `<label>` and isn't passed to the picker.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `statistic` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that picks the single or multiple statistic picker. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
