---
component: Cover controls
element: ha-cover-controls
code:
  - src/components/ha-cover-controls.ts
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

# Cover controls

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

1. **open**: opens the cover.
2. **stop**: stops the cover.
3. **close**: closes the cover.

### Statements

**Function** `[review]`

- `function.1` Opens, stops or closes a cover entity.

**Variants**

`[open]`

**States** `[review]`

- `state.1` A button for a feature the cover does not support is hidden but keeps its space.
- `state.2` A button is disabled when the action is not possible in the current state.

**Behaviour** `[review]`

- `behaviour.1` Clicks call the cover service directly and do not bubble further.

**Content** `[review]`

- `content.1` Open and close icons follow the cover's device class and state.

**Accessibility** `[review]`

- `accessibility.1` Button names are localised.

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
