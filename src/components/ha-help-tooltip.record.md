---
component: Help tooltip
element: ha-help-tooltip
code:
  - src/components/ha-help-tooltip.ts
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

# Help tooltip

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A help icon that shows a text in a tooltip.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: a help circle `ha-svg-icon`.
2. **tooltip**: an `ha-tooltip` with the label.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The tooltip shows on hover, focus and click. Its position can be set. Default: top.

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

- A `LitElement` that renders `ha-svg-icon` and `ha-tooltip`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
