---
component: Cover tilt controls
element: ha-cover-tilt-controls
code:
  - src/components/ha-cover-tilt-controls.ts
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

# Cover tilt controls

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement` and `ha-icon-button`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **open tilt**: opens the tilt.
2. **stop tilt**: stops the tilt.
3. **close tilt**: closes the tilt.

### Statements

**Function** `[review]`

- `function.1` Opens, stops or closes the tilt of a cover entity.

**Variants**

`[open]`

**States** `[review]`

- `state.1` A button for a feature the cover does not support is hidden but keeps its space.
- `state.2` A button is disabled when the action is not possible in the current state.

**Behaviour** `[review]`

- `behaviour.1` Clicks call the cover tilt service directly and do not bubble further.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Button names are localised. The stop button uses the same name as the cover stop button.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders three `ha-icon-button`s. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
