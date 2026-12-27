---
component: Condition icon
element: ha-condition-icon
code:
  - src/components/ha-condition-icon.ts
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

# Condition icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders an icon for an automation condition type.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows the icon for a condition type, like state, time or zone.

**Variants**

`[open]`

**States** `[review]`

- `state.1` A given icon wins over the looked-up icon.
- `state.2` Shows nothing while the icon loads.
- `state.3` Falls back to a built-in icon per condition type, or per integration domain, when no icon is found or there is no connection.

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

A `LitElement` that renders `ha-icon` or `ha-svg-icon` and resolves the icon from the icon translations. No styles of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
