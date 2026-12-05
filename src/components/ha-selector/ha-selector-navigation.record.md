---
component: Navigation selector
element: ha-selector-navigation
code:
  - src/components/ha-selector/ha-selector-navigation.ts
figma: "[open]"
related:
  - src/components/ha-navigation-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Navigation selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-navigation-picker`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The context comes from the selector, else from the context it gets.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `navigation` selector type.
- `integration.2` Uses a context type from `src/panels/lovelace/components/hui-action-editor`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-navigation-picker` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
