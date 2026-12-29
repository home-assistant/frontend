---
component: State history line chart
element: state-history-chart-line
code:
  - src/components/chart/state-history-chart-line.ts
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

# State history line chart

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-chart-base` as a line chart of numeric entity history. Usually rendered by `state-history-charts`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Logarithmic scale.
- `variant.2` Fit y data: the y axis fits the data instead of the set minimum and maximum.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The x axis keeps growing to now, also without new data.
- `behaviour.2` Clicking a legend label opens more info for its entity, also for the extra series of climate, water heater and humidifier entities.
- `behaviour.3` Zooming fires an event with the chart's index, so `state-history-charts` can sync the zoom of its charts.
- `behaviour.4` Reports its y axis width, so charts in a group can line up.
- `behaviour.5` The y axis room is measured again when the number precision changes on zoom.
- `behaviour.6` Legend values follow the current states and attributes of the chart's entities, also while new history data waits to be applied.

**Content** `[review]`

- `content.1` Tooltips show the time, then each series with its formatted value. Temperatures use the temperature helper.
- `content.2` When data also comes from long term statistics, the tooltip says whether a value comes from statistics or history.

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

A `LitElement` around `ha-chart-base`. The series are built in `state-history-chart-line-data.ts`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                     | Reason                                                                                                                                                                   | By           |
| ------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| before record | Hovered points are indexed by series                         | So looking up each dataset on every mouse move stays quick                                                                                                               | code comment |
| before record | The y axis room is measured again on a precision change      | Otherwise it only grows and can't shrink when zooming back out                                                                                                           | code comment |
| before record | The data is regenerated when it gets old                     | So the x axis grows even when there is no new data                                                                                                                       | code comment |
| before record | Legend ids are mapped back to entity ids with known suffixes | Climate, water heater and humidifier charts add suffixes for their extra series                                                                                          | code comment |
| 2026-12-29    | The chart reads its entities' states itself                  | Large histories wait before new data is applied, and legend values, also those from attributes such as a climate entity's current temperature, should not wait with them | PR #57301    |
