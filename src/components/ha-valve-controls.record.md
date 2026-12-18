---
component: Valve controls
element: ha-valve-controls
code:
  - src/components/ha-valve-controls.ts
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

# Valve controls

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` row of icon buttons that open, stop and close a valve.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **open**: icon button that opens the valve.
2. **stop**: icon button that stops the valve.
3. **close**: icon button that closes the valve.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` A button is hidden but keeps its space when the valve doesn't support it.
- `state.2` A button is disabled when the action isn't possible in the current state.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Each button has a localised name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders three `ha-icon-button`s and calls the valve actions. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
