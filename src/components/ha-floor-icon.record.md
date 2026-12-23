---
component: Floor icon
element: ha-floor-icon
code:
  - src/components/ha-floor-icon.ts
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

# Floor icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows the icon of a floor.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Without its own icon, the floor gets a default icon for its level: ground floor, first to third floor and first basement level have their own icons, other levels get a house.

**States** `[review]`

- `state.1` Renders nothing without a floor.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The icon is hidden from assistive technology, like `ha-svg-icon`.

**Integration** `[review]`

- `integration.1` Mismatch: the `icon` property is declared but never used. The icon only comes from the floor.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-icon` for the floor's own icon or `ha-svg-icon` for the default one. The file also exports the default icon helpers.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
