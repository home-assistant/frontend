---
component: Areas display editor
element: ha-areas-display-editor
code:
  - src/components/ha-areas-display-editor.ts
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

# Areas display editor

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders `ha-items-display-editor` for all areas inside an outlined `ha-expansion-panel`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Sets the order of the areas and which areas are hidden.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Empty order and hidden lists are left out of the value.

**Content** `[review]`

- `content.1` Each area shows its icon and, when it has one, its floor.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Mismatch: `helper`, `disabled` and `required` are declared, but the component doesn't use them.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-expansion-panel` and `ha-items-display-editor`. No styles of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
