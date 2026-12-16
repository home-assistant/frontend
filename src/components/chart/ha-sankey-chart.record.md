---
component: Sankey chart
element: ha-sankey-chart
code:
  - src/components/chart/ha-sankey-chart.ts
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

# Sankey chart

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-chart-base` with a Sankey series.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Horizontal (default) or vertical.
- `variant.2` Show values: adds the values to the node labels.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Nodes without a value are left out.
- `behaviour.2` Links without a value take the remaining capacity of their nodes, in order.
- `behaviour.3` The label font shrinks so the longest word fits on one line. Labels too small to read are hidden.
- `behaviour.4` Clicking a node that has an entity fires a node click event. Clicks on links are ignored.
- `behaviour.5` It can be zoomed and panned through the chart base.

**Content** `[review]`

- `content.1` Tooltips show the node, or the link from source to target, with the formatted value.
- `content.2` Numbers and units stay left to right in right-to-left languages.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used by energy, power and water Sankey cards in `src/panels/lovelace/cards/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` around `ha-chart-base`. No theme-facing custom properties.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                   | Reason                                                       | By           |
| ------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------ |
| before record | Values are kept left to right                                              | So numbers and units read correctly in right-to-left locales | code comment |
| before record | Labels use left-to-right marks on the canvas                               | They keep values left to right without creating wrap points  | code comment |
| before record | Unreadable labels drop all their lines instead of getting a zero font size | Safari draws a zero size canvas font at its default size     | code comment |
