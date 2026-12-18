---
component: Trace script graph
element: hat-script-graph
code:
  - src/components/trace/hat-script-graph.ts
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

# Trace script graph

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Draws the steps of an automation or script trace as a graph of `hat-graph-node`, `hat-graph-branch` and `hat-graph-spacer`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **graph**: triggers, conditions and actions from top to bottom, in a scroll area.
2. **triggers**: a branch of trigger nodes at the start.
3. **steps**: nodes for conditions and actions, and branches for choose, if, repeat, parallel and sequence blocks.
4. **previous and next buttons**: step through the nodes the run reached.
5. **error**: a message when the graph can't be drawn.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Tracked: the path the run took is drawn solid.
- `state.2` Selected: the active node, scrolled into view.
- `state.3` Not enabled, error and not triggered come from the trace.

**Behaviour** `[review]`

- `behaviour.1` Focusing a node selects it and fires a node selected event.
- `behaviour.2` Only nodes the run reached are in the tab order.
- `behaviour.3` When the trace changes and the selection isn't in it, the first tracked node is selected.
- `behaviour.4` The previous and next buttons are disabled at the ends.

**Content** `[review]`

- `content.1` Button labels are localised.
- `content.2` Mismatch: the error text when the graph can't be drawn is hard-coded English.

**Accessibility** `[review]`

- `accessibility.1` Nodes are images and blocks are groups, named from labels the caller passes. The selected one carries `aria-current`, and disabled blocks carry `aria-disabled`.
- `accessibility.2` Head nodes inside blocks are hidden from assistive technology.

**Integration** `[review]`

- `integration.1` Used by the automation and script trace pages.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement`. The tree comes from `TraceTree` in `src/data/trace-tree`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                         | Reason                                                                              | By           |
| ------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------ |
| before record | An empty default branch is left out when nothing follows         | It leads nowhere                                                                    | code comment |
| before record | Both `action` and the legacy `service` key are read for the icon | Traces keep the config as it was stored. A templated service keeps the generic icon | code comment |
| before record | Node backgrounds use the same colour chain as `ha-card`          | So nodes match the editor rows                                                      | code comment |
