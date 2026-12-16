---
component: Trace graph node
element: hat-graph-node
code:
  - src/components/trace/hat-graph-node.ts
figma: "[open]"
related:
  - src/components/trace/hat-script-graph.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Trace graph node

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Internal part of `hat-script-graph`, not for direct use. Draws one step of the graph.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **connector**: a line up to the previous node.
2. **body**: a rounded square, or a diamond for building blocks.
3. **icon**: from a path or the icon slot.
4. **error badge**: an exclamation mark on the corner.
5. **count badge**: on the bottom edge. Shows 9+ above nine.
6. **strike**: a line through the icon when not enabled.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Building block: a rotated diamond with a smaller icon.
- `variant.2` Graph start: no connector above.

**States** `[review]`

- `state.1` Tracked: a solid connector in the track colour.
- `state.2` Active: a thicker stroke in the active colour.
- `state.3` Hover: the stroke changes colour.
- `state.4` Error: a red border and badge. The connector above keeps the tracked colour.
- `state.5` Not triggered: a dashed border.
- `state.6` Not enabled: a grey body, a faded icon and a strike.
- `state.7` With a count badge the node sits above the next connector.
- `state.8` Mismatch: the JSDoc lists `active` and `track`, but they aren't declared. They only work as attributes the parent sets.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Focusable by default, unless `nofocus` is set. Focus has no outline.
- `accessibility.2` It has no role or name of its own. `hat-script-graph` sets them.

**Integration** `[review]`

- `integration.1` The connector line has flat ends.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that draws an SVG node. Colours come from custom properties that `hat-script-graph` sets, sizes from `hat-graph-const.ts`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                   | Reason                                                                                                      | By                             |
| ------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------ |
| before record | An error only colours the node                             | The run did reach it, so the connector above stays on the tracked colour                                    | code comment                   |
| before record | Not enabled fades the icon and strike, not the whole group | Group opacity would fade the badges too, and the body is kept at full strength so the grey doesn't wash out | code comment                   |
| before record | The SVG may overflow                                       | Rotated building blocks and corner badges reach outside the node box                                        | code comment                   |
| before record | A node with a count badge is raised                        | The badge overlaps the next node's connector                                                                | code comment                   |
| 2026-12-08    | `line-caps` removed, it never applied                      | Round ends would change the dash pattern and differ from the branch lines                                   | matthiasdebaat and bramkragten |
