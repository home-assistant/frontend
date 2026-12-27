---
component: Tree indicator
element: ha-tree-indicator
code:
  - src/components/ha-tree-indicator.ts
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

# Tree indicator

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that draws a dashed tree connector for a nested list row.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` End: the last child, where the vertical line stops at the branch.

**States**

`[open]`

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The SVG has no `aria-hidden` and no name.

**Integration** `[review]`

- `integration.1` Used for nested rows, like areas under a floor and child devices in the target picker.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders an SVG with `display: block`, so it fills the host without overflowing it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                           | Reason                                                                             | By           |
| ------------- | ---------------------------------- | ---------------------------------------------------------------------------------- | ------------ |
| before record | The SVG stretches to the host      | So the connector spans the full height of a taller row instead of a centred square | code comment |
| before record | The lines don't scale with the SVG | So the line width and dashes stay the same however far it stretches                | code comment |
