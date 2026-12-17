---
component: Constant selector
element: ha-selector-constant
code:
  - src/components/ha-selector/ha-selector-constant.ts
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

# Constant selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders text only, no control.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Renders nothing when disabled.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Shows the translated label when there is one, else the label, else the value.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `constant` selector type.
- `integration.2` `ha-selector-choose` sets the constant value when a constant choice is picked.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that returns text from `render`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
