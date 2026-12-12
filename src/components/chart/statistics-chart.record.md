---
component: Statistics chart
element: statistics-chart
code:
  - src/components/chart/statistics-chart.ts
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

# Statistics chart

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-chart-base` with long term statistics.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Chart type: `line` (default), `line-stack`, `bar`, `bar-stack`.
- `variant.2` Logarithmic scale.
- `variant.3` Fit y data.
- `variant.4` Hide legend.

**States** `[review]`

- `state.1` History integration not loaded, loading, or no statistics: a localised message replaces the chart.
- `state.2` Highlight: a time range stays clear while the rest fades.
- `state.3` `[review]` Loading with a height given: the loading block takes that height, so the skeleton drawn over it is as big as the chart.
- `state.4` `[review]` Loading without a height: a placeholder as tall as `ha-chart-base` draws a chart by default, half its width and at least 200px, capped by `--chart-max-height` as a max height, so a percentage that can't resolve leaves the height alone.

**Behaviour** `[review]`

- `behaviour.1` In select mode, a click selects the period that contains it, and a drag every period it touches. Hidden series are left out.
- `behaviour.2` Clicking a legend label opens more info for its entity. External statistics open nothing, and when all are external the labels only toggle.
- `behaviour.3` Bar charts keep the y axis anchored at zero.

**Content** `[review]`

- `content.1` Tooltips show only the date for day, month and year periods, and the time and range for shorter ones.
- `content.2` Y axis numbers use the locale, with a precision fitted to the range.

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` around `ha-chart-base`. The series are built in `statistics-chart-data.ts`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                | Reason                                                 | By           |
| ------------- | ------------------------------------------------------- | ------------------------------------------------------ | ------------ |
| before record | Series names are regenerated when the formatters change | They are cached in the chart data                      | code comment |
| before record | External statistics open nothing                        | They aren't real entities                              | code comment |
| before record | Bar chart precision is based on the range from zero     | Bars stay anchored at zero, so that is the range shown | code comment |
| before record | The legend is only updated when it changed              | Otherwise it triggers an options update                | code comment |
