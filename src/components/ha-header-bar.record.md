---
component: Header bar
element: ha-header-bar
code:
  - src/components/ha-header-bar.ts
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

# Header bar

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A bar with a navigation icon, a title and actions.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **navigation icon**: slot at the start.
2. **title**: slot after the navigation icon. One line, cut off with an ellipsis.
3. **actions**: slot at the end.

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

**Accessibility** `[review]`

- `accessibility.1` The actions section has the toolbar role. The bar adds no arrow-key handling.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with slots and its own layout.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
