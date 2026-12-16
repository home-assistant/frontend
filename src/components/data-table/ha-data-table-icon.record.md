---
component: Data table icon
element: ha-data-table-icon
code:
  - src/components/data-table/ha-data-table-icon.ts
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

# Data table icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. An icon with a tooltip, for data table cells.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: `ha-svg-icon` in the secondary text colour.
2. **tooltip**: `ha-tooltip` with the caller's text.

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

- `accessibility.1` The icon has no name of its own. Its text is only in the tooltip.

**Integration** `[review]`

- `integration.1` Only used by the users page in `src/panels/config/users/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-svg-icon` and `ha-tooltip`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
