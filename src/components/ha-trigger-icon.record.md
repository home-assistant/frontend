---
component: Trigger icon
element: ha-trigger-icon
code:
  - src/components/ha-trigger-icon.ts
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

# Trigger icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that shows the icon for an automation trigger type.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Uses an icon passed in, then the icon from the icon translations, then a built-in icon for the trigger or its domain.

**Variants**

`[open]`

**States** `[review]`

- `state.1` While the icon is being looked up, nothing is shown.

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

A `LitElement` that renders `ha-icon` or `ha-svg-icon`. The same file exports the built-in trigger icons. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
