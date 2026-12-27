---
component: Floors picker
element: ha-floors-picker
code:
  - src/components/ha-floors-picker.ts
figma: "[open]"
related:
  - src/components/ha-floor-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Floors picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-floor-picker`. Picks several floors with one floor picker per floor.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **picked floor**: an `ha-floor-picker` for each selected floor.
2. **add picker**: an empty `ha-floor-picker` at the end to add a floor.

### Statements

**Function** `[review]`

- `function.1` Picks a list of floors, with the same filters as the floor picker.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Required only applies to the add picker, and only while no floor is selected.
- `state.2` Disabled applies to every picker.

**Behaviour** `[review]`

- `behaviour.1` The add picker leaves out floors that are already selected, and empties itself after a pick.
- `behaviour.2` Clearing a picked floor removes it. Changing it to a floor that is already selected removes it too.

**Content** `[review]`

- `content.1` Picked pickers and the add picker take separate labels. Helper and placeholder only go to the add picker.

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

A `LitElement` that renders a list of `ha-floor-picker` elements.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
