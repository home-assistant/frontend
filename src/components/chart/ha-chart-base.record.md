---
component: Chart base
element: ha-chart-base
code:
  - src/components/chart/ha-chart-base.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Chart base

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement` with `MobileAwareMixin`. Renders an ECharts chart and adds its own legend, zoom controls and keyboard sonification. The other charts in `components/chart/` render it.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **chart**: the ECharts canvas.
2. **legend**: custom legend under the chart, or next to the y axis, with a visibility toggle and a label per series.
3. **expand legend chip**: shows how many legend items are hidden, or collapses them again.
4. **zoom slider**: `ha-chart-zoom-slider` under the plot, once zoomed.
5. **zoom reset button**: shown once zoomed when the slider isn't.
6. **top controls**: slots for a search field and extra buttons.
7. **sonification output**: where Chart2Music writes its announcements.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Zoom slider: `auto` (default) shows the slider once zoomed, `never` hides every zoom control.
- `variant.2` Select mode: `none` (default), `point` selects on click, `range` also selects on drag instead of zooming.
- `variant.3` Small controls: smaller top controls.
- `variant.4` Grow for zoom slider: the host grows to fit the slider instead of giving up plot height.
- `variant.5` Legend position: under the chart, or next to the y axis.

**States** `[review]`

- `state.1` Hidden series: the legend toggle shows an empty circle and the series is left out of the chart.
- `state.2` Expanded legend: all legend items show.
- `state.3` Zoomed: the slider or the reset button shows.
- `state.4` Highlight: everything outside a time range fades.
- `state.5` Loading sonification: the chart is marked busy.

**Behaviour** `[review]`

- `behaviour.1` A legend toggle hides or shows its series. Ctrl+click (cmd+click on Mac) or a long press on touch shows only that series. Doing it again shows all series.
- `behaviour.2` A legend label toggles its series. With click for more info, it fires an event so the page can open more info instead.
- `behaviour.3` Zoom: the modifier key with the scroll wheel, a touchpad pinch, or a drag on the plot. A horizontal scroll pans a zoomed chart. Plain vertical scrolling scrolls the page.
- `behaviour.4` On touch devices a drag pans only once zoomed, and the tooltip opens on a tap. A tap elsewhere closes it.
- `behaviour.5` The chart is only set up and updated while it is on screen, has a size and the page is visible. Changes made meanwhile are applied when it shows again.
- `behaviour.6` Resizing waits for dashboard layout transitions and running animations.
- `behaviour.7` Animations are off when reduced motion is requested.
- `behaviour.8` A theme change rebuilds the chart.
- `behaviour.9` Legend items that don't fit are hidden behind the expand chip.
- `behaviour.10` `[open]` A chart can limit zoom to a minimum visible span. A narrower selection keeps the selected time in view.

**Content** `[review]`

- `content.1` Time axis labels adapt to the visible time span.
- `content.2` Control names and legend texts are localised.

**Accessibility** `[review]`

- `accessibility.1` When the data can be sonified, the chart is a focusable application with a localised name. Keyboard focus loads Chart2Music, which presents the data as sound and text. Pointer focus doesn't start it.
- `accessibility.2` The chart keeps its tab stop while it has focus, also when it stops being sonifiable.
- `accessibility.3` Legend toggles carry `aria-pressed`. Focus stays on the same legend item when items move.
- `accessibility.4` Mismatch: the legend toggle is icon only. Its name comes only from `title`.

**Integration** `[review]`

- `integration.1` Listens for the `hass-layout-transition` window event.
- `integration.2` Callers can limit its height with a custom property.
- `integration.3` The focus outline of the legend buttons uses `--ha-border-radius-sm`, like the chart's own focus outline.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `LitElement` with `MobileAwareMixin` and drives an ECharts instance. Chart2Music is loaded on demand.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                             | Reason                                                                                                    | By           |
| ------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Chart2Music is only fetched once keyboard focus moves into a chart   | It adds a large download                                                                                  | code comment |
| before record | Pointer focus doesn't start sonification                             | Chart2Music only responds to the keyboard, and once connected it moves the tooltip to the first point     | code comment |
| before record | The chart stays focusable while it holds focus                       | Dropping the tab index would reset focus to the document and lose the user's place in the tab order       | code comment |
| before record | Charts that can't be described stay silent                           | So someone who only pressed Tab doesn't get an error                                                      | code comment |
| before record | Visibility starts as true                                            | So a chart on screen renders on its first update instead of waiting for the observers                     | code comment |
| before record | Wheel events are captured before ECharts gets them                   | ECharts cancels every wheel event over the plot, so only a zoom gesture is passed on                      | code comment |
| before record | On touch devices a drag pans only once zoomed                        | So an unzoomed chart doesn't take over page scrolling                                                     | code comment |
| before record | Mouse users solo a series with cmd+click on Mac                      | Ctrl+click is a right click there                                                                         | code comment |
| before record | Only a primary press starts drag to zoom                             | A context menu would leave it stuck                                                                       | code comment |
| before record | Legend focus is restored after an update                             | The legend reuses its buttons when items move, which would leave focus on another item                    | code comment |
| before record | The zoom slider and the axis legend aren't mirrored in right-to-left | The chart isn't mirrored                                                                                  | code comment |
| before record | Tooltip options are copied before they are changed                   | Callers may cache the options object, and changing it in place would leak across charts                   | code comment |
| before record | Symbols aren't drawn for every point of a dense line                 | Drawing them makes every tooltip move repaint hundreds of them                                            | code comment |
| before record | Bar charts and timelines use another zoom filter mode than lines     | The custom mode causes rendering issues for bars, and bars that cross the visible edge must be kept       | code comment |
| 2026-12-16    | Legend focus outline uses `--ha-border-radius-sm`                    | It's 4px, the same as the fallback and the chart's own focus outline. No visible change. Agreed on Slack. | bramkragten  |
