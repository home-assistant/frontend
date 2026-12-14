---
component: Input chip
element: ha-input-chip
code:
  - src/components/chips/ha-input-chip.ts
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

# Input chip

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

- `variant.1` Removable by default, so it shows the remove button.
- `variant.2` Avatar: the slotted icon is shown as a circle.

**States** `[review]`

- `state.1` Selected: a tinted fill and no outline. The theme can override them.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Selected is only a style. It doesn't set `aria-pressed` or any other state on the inner button.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaChipBase`, which extends `HaButton` but renders its own markup: a container, the main action as a button or link, an optional remove button and icon areas.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
