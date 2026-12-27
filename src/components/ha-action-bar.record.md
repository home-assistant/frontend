---
component: Action bar
element: ha-action-bar
code:
  - src/components/ha-action-bar.ts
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

# Action bar

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that lays out its slotted actions in a row.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **actions**: the default slot, for example `ha-button` elements.
2. **top border**: a divider above the bar.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Placed below a scrolling list or content area. The top border can be set to match the border of the parent.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with a single slot and its own layout styles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
