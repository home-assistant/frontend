---
component: Chart zoom slider
element: ha-chart-zoom-slider
code:
  - src/components/chart/ha-chart-zoom-slider.ts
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

# Chart zoom slider

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Rendered by `ha-chart-base` under a zoomed chart, and by the history panel.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **track**: the full range. Pressing it beside the range centres the range there.
2. **range**: the visible part, a pill that can be dragged.
3. **start and end thumbs**: drag handles at each end of the range.

### Statements

**Function** `[review]`

- `function.1` Shows and changes which part of a chart's range is visible. It fires an event with the new start and end, and the chart applies it.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Hover: the track and the range change colour, only on devices that support hover.
- `state.2` Dragging: the range shows a grabbing cursor.

**Behaviour** `[review]`

- `behaviour.1` Dragging the range moves it. Dragging a thumb moves one end. The range never gets smaller than a minimum span.
- `behaviour.2` A double tap anywhere on the slider asks to reset to the full range.
- `behaviour.3` Arrow keys move the range, or one end, by a tenth of the span. Home and End move to the edge.

**Content** `[review]`

- `content.1` Values are shown as localised percentages.

**Accessibility** `[review]`

- `accessibility.1` The range and both thumbs are focusable sliders with localised names and value texts. The range's value text gives both ends.

**Integration**

`[open]`

- `integration.1` `[open]` The slider uses the chart's minimum span for both thumb movement and accessible bounds.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own track, range and thumbs, shaped like `ha-switch`. No theme-facing custom properties.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                               | Reason                                                           | By           |
| ------------- | ------------------------------------------------------ | ---------------------------------------------------------------- | ------------ |
| before record | The range keeps a minimum width                        | So the range between the thumbs can always be grabbed            | code comment |
| before record | Double taps are timed by the component                 | Touch browsers don't reliably fire double click                  | code comment |
| before record | Only a press released where it started counts as a tap | So a quick drag followed by another press doesn't reset the zoom | code comment |
| before record | A move with no button pressed ends the drag            | The release can be missed                                        | code comment |
| before record | Shrinking from an end steps by a ninth of the span     | A ninth of a shrunk span undoes a tenth of the original one      | code comment |
| before record | The range uses the `ha-switch` thumb colour            | It stands out in both themes                                     | code comment |
