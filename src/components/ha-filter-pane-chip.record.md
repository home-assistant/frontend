---
component: Filter pane chip
element: ha-filter-pane-chip
code:
  - src/components/ha-filter-pane-chip.ts
figma: "[open]"
related:
  - src/components/chips/ha-assist-chip.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Filter pane chip

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-assist-chip`. Adds an optional leading icon and a count badge.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **chip**: an `ha-assist-chip` with its own corner shape.
2. **icon**: optional leading `ha-svg-icon`.
3. **badge**: the number of active filters, at the top end corner.

### Statements

**Function** `[review]`

- `function.1` A chip for a filter pane, with a badge for the number of active filters. It has no click handling of its own: the caller opens the pane.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Active and disabled are passed to the chip.
- `state.2` The badge only shows when at least one filter is active.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The badge sits outside the chip, so the count isn't part of the chip's accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-assist-chip` and a badge. It sets the chip's corner shape. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                          | Reason                                              | By             |
| ---------- | --------------------------------- | --------------------------------------------------- | -------------- |
| 2026-12-05 | JSDoc corrected to match the code | Mismatch fixed in the JSDoc: `function.1` rewritten | matthiasdebaat |
