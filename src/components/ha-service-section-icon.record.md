---
component: Action section icon
element: ha-service-section-icon
code:
  - src/components/ha-service-section-icon.ts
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

# Action section icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows the icon of a section in an action's fields.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows the given icon, or looks up the section's icon from the integration's icon translations.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Renders nothing while the icon loads, without a connection, or when no icon is found.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used in the section headers of `ha-service-control`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that loads the icon with an async task and renders `ha-icon`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
