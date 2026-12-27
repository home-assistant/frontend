---
component: Metric
element: ha-metric
code:
  - src/components/ha-metric.ts
figma: "[open]"
related:
  - src/components/ha-settings-row.record.md
  - src/components/ha-bar.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Metric

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows a percentage value as a settings row with a heading, the number and an `ha-bar`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` The bar has three colour levels: ok, warning and critical, set by fixed thresholds on the value.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The value is rounded to one decimal and shown with a percent sign, left to right.
- `content.2` The tooltip is shown through the `title` attribute.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used in the system information dialog in `src/panels/config/repairs/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-settings-row` and `ha-bar`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
