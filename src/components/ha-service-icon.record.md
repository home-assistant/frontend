---
component: Action icon
element: ha-service-icon
code:
  - src/components/ha-service-icon.ts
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

# Action icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows the icon of an action.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows the given icon, or looks up the action's icon from the integration's icon translations.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Renders nothing while the icon loads.
- `state.2` Without a connection, or when no icon is found, it shows the domain's fallback icon or a default action icon.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The icon has no accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that loads the icon with an async task and renders `ha-icon` or `ha-svg-icon`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
