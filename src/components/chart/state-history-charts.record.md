---
component: State history charts
element: state-history-charts
code:
  - src/components/chart/state-history-charts.ts
figma: "[open]"
related:
  - src/components/chart/state-history-chart-line.record.md
  - src/components/chart/state-history-chart-timeline.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# State history charts

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Turns a history result into a timeline for entities without numbers and one line chart per unit.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **timeline**: `state-history-chart-timeline`, split into chunks when virtualised.
2. **line charts**: `state-history-chart-line`, one per unit.
3. **info text**: replaces the charts when history is off, loading or empty.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Virtualize: the charts scroll in a virtualised list and the timeline is split into chunks.
- `variant.2` Sync charts: zooming one chart zooms the others, and the zoom slider is hidden.

**States** `[review]`

- `state.1` History integration not loaded, loading, or no history: a localised message replaces the charts.
- `state.2` `[review]` Loading with a height given, outside a virtualised list: the loading block takes that height, so the skeleton drawn over it is as big as the charts.
- `state.3` `[review]` Line chart placeholders while loading are as tall as `ha-chart-base` draws a chart by default, half their width and at least 200px, capped by `--chart-max-height` as a max height, so a percentage that can't resolve leaves the height alone.

**Behaviour** `[review]`

- `behaviour.1` All charts use the widest y axis width, so their plots line up.
- `behaviour.2` With up to now, the end time is now, or the newest state's time when that is later.
- `behaviour.3` The scroll position of the virtualised list is restored.
- `behaviour.4` Fires a zoom event when synced charts zoom.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Callers can limit its height and the timeline's top margin with custom properties.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders the line and timeline charts, in `lit-virtualizer` when virtualised.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                        | Reason                                                                                                       | By           |
| ------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------ |
| before record | The end time follows the newest state when it is later than now | A browser clock behind the server's would put the newest states past the end time, and the charts drop those | code comment |
| before record | That time is rounded up                                         | Date truncates sub-millisecond timestamps                                                                    | code comment |
