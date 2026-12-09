---
component: Assist chip
element: ha-assist-chip
code:
  - src/components/chips/ha-assist-chip.ts
figma: "[open]"
related:
  - src/components/ha-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Assist chip

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `HaChipBase` in `chips/ha-chip-base.ts`, a base class with no tag and no record. `HaChipBase` extends `ha-button`, see its record. Only what this chip adds to the base is listed here.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Default: outlined, with a transparent container.
- `variant.2` Filled: no outline. The theme sets the fill.
- `variant.3` Elevated: a small shadow. The style for it lives in the base class.

**States** `[review]`

- `state.1` Active: the theme sets the fill.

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

- Extends `HaChipBase`, which extends `HaButton` but renders its own markup: a container, the main action as a button or link, an optional remove button and icon areas. The base sets the defaults to neutral, outlined and size `s`.
- This file maps its own variables onto the base's chip variables.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
