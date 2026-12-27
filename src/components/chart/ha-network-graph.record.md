---
component: Network graph
element: ha-network-graph
code:
  - src/components/chart/ha-network-graph.ts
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

# Network graph

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-chart-base` with an ECharts graph, laid out by a force layout or as a tree.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **chart**: `ha-chart-base` with the graph.
2. **legend**: the node categories, at the bottom, when there are any.
3. **physics button**: turns the force layout on and off. Hidden in tree layout.
4. **labels button**: shows and hides node labels.
5. **search and button slots**: passed on to the chart's top controls.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Force layout (default).
- `variant.2` Tree layout: nodes at the positions of the data, growing from left to right, without the force layout.

**States** `[review]`

- `state.1` Physics on or off. It starts off for very large graphs.
- `state.2` Labels shown or hidden.
- `state.3` Search: nodes that match are highlighted and the rest fades.
- `state.4` Selected node: the view centres on it with its neighbours visible, and follows it until the user moves the view.
- `state.5` Hover focus: hovering a node highlights its neighbours and fades the rest.

**Behaviour** `[review]`

- `behaviour.1` Dragged nodes stay where they are dropped. The force layout moves the others.
- `behaviour.2` A click near a small node clicks it, within a radius the caller sets.
- `behaviour.3` When a link click is replaced by a node click, the page gets one click.
- `behaviour.4` The layout only animates when few nodes are visible. Reduced motion is respected.
- `behaviour.5` Fires an event for every drawn frame while the graph moves, and when the legend selection changes.
- `behaviour.6` The graph chart module is loaded on demand.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The physics and labels buttons carry `aria-pressed` and localised labels.

**Integration** `[review]`

- `integration.1` Used by the network pages of integrations in `src/panels/config/integrations/`, such as Z-Wave, ZHA, Matter, MQTT, Bluetooth and LoRaWAN.
- `integration.2` The button labels come from the `ui.panel.config.common.graph` translations.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` around `ha-chart-base`. Layout logic lives in `network-layout-controller.ts` and `network-graph-view.ts`. No theme-facing custom properties.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                  | Reason                                                                                              | By           |
| ------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------ |
| before record | Dropped node positions aren't reactive                                    | A new series option starts the layout again, so a drop only reaches the option with the next render | code comment |
| before record | A click next to a small node clicks the nearest node                      | Such a click hits nothing, or a link that runs to the node's centre                                 | code comment |
| before record | The component moves a dragged node itself when the layout doesn't animate | Otherwise ECharts runs the whole force layout on every move and puts the node back                  | code comment |
| before record | Pins go into the running force layout and into the item option            | A new series option would start the layout again                                                    | code comment |
| before record | A rendered event fires for every drawn frame                              | So the page can place things next to nodes while the graph moves, and stays idle when it doesn't    | code comment |
| before record | The legend selection lists every category                                 | A category left out keeps its last selection                                                        | code comment |
| before record | Nodes of a tree keep their size when zooming                              | So a zoom spreads the rows instead of growing the nodes into each other                             | code comment |
