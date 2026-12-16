---
component: Trace graph spacer
element: hat-graph-spacer
code:
  - src/components/trace/hat-graph-spacer.ts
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

# Trace graph spacer

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Internal part of `hat-script-graph`, not for direct use. A vertical line that fills an empty branch.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Tracked: a solid line in the track colour. Otherwise dashed.
- `state.2` Inside a disabled element: the disabled colour.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` `hat-script-graph` hides it from assistive technology.

**Integration** `[review]`

- `integration.1` The connector line has flat ends.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that draws one SVG path. Sizes and colours come from custom properties that `hat-script-graph` sets.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                              | Reason                                                                    | By                             |
| ---------- | ------------------------------------- | ------------------------------------------------------------------------- | ------------------------------ |
| 2026-12-05 | JSDoc corrected to match the code     | Mismatch fixed in the JSDoc: `state.3` removed                            | matthiasdebaat                 |
| 2026-12-08 | Invalid CSS fixed                     | The stray `}` removed                                                     | matthiasdebaat                 |
| 2026-12-08 | `line-caps` removed, it never applied | Round ends would change the dash pattern and differ from the branch lines | matthiasdebaat and bramkragten |
