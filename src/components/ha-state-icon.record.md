---
component: State icon
element: ha-state-icon
code:
  - src/components/ha-state-icon.ts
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

# State icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that shows the icon for an entity and its state.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Uses, in order: an icon passed in, the icon set in the entity registry, the icon attribute of the state, then the icon from the icon translations.
- `function.2` Falls back to a built-in icon for the domain when the icon can't be looked up.

**Variants**

`[open]`

**States** `[review]`

- `state.1` While the icon is being looked up, nothing is shown.
- `state.2` A state value can be passed to show the icon for another state than the current one.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` With `stateTitle`, the host's `title` is the formatted entity state.
- `accessibility.2` The icon itself has no accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-icon` or `ha-svg-icon`. It reads registries, config and connection from context. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
