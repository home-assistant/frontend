---
component: State history timeline
element: state-history-chart-timeline
code:
  - src/components/chart/state-history-chart-timeline.ts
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

# State history timeline

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-chart-base` as a timeline of entity states, one row per entity. Usually rendered by `state-history-charts`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Inside labels: each row's name sits in the plot under its bar, with taller rows, instead of in a column on the side.
- `variant.2` Narrow: less room for names in the plot.
- `variant.3` Chunked: part of a virtualised list, which also uses the taller rows with inside labels.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The height follows the number of rows. The host grows for the zoom slider instead of giving up plot height.
- `behaviour.2` The state text shows inside a bar only when it fits.
- `behaviour.3` Clicking a row name opens more info for its entity.
- `behaviour.4` Zooming fires an event with the chart's index, for syncing.
- `behaviour.5` The x axis keeps growing to now, also without new data.

**Content** `[review]`

- `content.1` Tooltips show the entity name, the state, start and end time and a localised duration.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Mismatch: the click for more info property is declared but never read. Clicking a row name always opens more info.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` around `ha-chart-base` with small controls. The series are built in `state-history-chart-timeline-data.ts`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                           | Reason                                                                                                        | By           |
| ------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | With inside labels, names sit under each row's bar | This matches the line charts, whose legend sits under the plot. Taller rows keep a name clear of the next bar | code comment |
| before record | The pointed time is marked with a line             | The item tooltip draws no axis line, also where a tap opens the tooltip                                       | code comment |
| before record | The chart width falls back to a default            | It is zero inside a hidden container, such as a section with a visibility condition                           | code comment |
| before record | The data is regenerated when it gets old           | So the x axis grows even when there is no new data                                                            | code comment |
