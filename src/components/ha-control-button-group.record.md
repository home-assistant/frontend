---
component: Control button group
element: ha-control-button-group
code:
  - src/components/ha-control-button-group.ts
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

# Control button group

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Lays out its children in a row or a column, each taking an equal share of the space.

**Variants** `[review]`

- `variant.1` Horizontal (default) or vertical.
- `variant.2` In the vertical layout, every child except the last loses the end margin and gets space below, as in the horizontal layout.

**States**

`[open]`

**Behaviour**

`[open]`

**Content**

`[open]`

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

- A `LitElement` with a single default slot and flex layout.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                      | Reason                                              | By          |
| ---------- | ------------------------------------------------------------- | --------------------------------------------------- | ----------- |
| 2026-12-16 | Vertical layout spaces all children, not only control buttons | The same as the horizontal layout. Agreed on Slack. | bramkragten |
