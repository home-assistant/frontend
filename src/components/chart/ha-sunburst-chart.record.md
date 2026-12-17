---
component: Sunburst chart
element: ha-sunburst-chart
code:
  - src/components/chart/ha-sunburst-chart.ts
figma: "[open]"
related:
  - src/components/chart/ha-chart-base.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Sunburst chart

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-chart-base` with a sunburst series.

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

- `behaviour.1` The root is an empty centre. Each ring further out is a deeper level and gets less room than the one inside it.
- `behaviour.2` Items without a colour take their parent's colour. Top level items get graph colours in order.
- `behaviour.3` Hovering a segment highlights it and its ancestors.
- `behaviour.4` Items keep the order they are given in.
- `behaviour.5` The sunburst chart module is loaded on demand.

**Content** `[review]`

- `content.1` Labels show only on the first ring, and are hidden where segments are too small or overlap.
- `content.2` Tooltips show the name and the formatted value.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used by the storage breakdown chart in `src/panels/config/storage/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` around `ha-chart-base`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
