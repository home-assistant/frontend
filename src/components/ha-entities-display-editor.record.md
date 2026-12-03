---
component: Entities display editor
element: ha-entities-display-editor
code:
  - src/components/ha-entities-display-editor.ts
figma: "[open]"
related:
  - src/components/ha-items-display-editor.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entities display editor

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-items-display-editor`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Sets the order and visibility of a list of entities.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Entities without a state are left out.
- `behaviour.2` Empty order and hidden lists are removed from the value.

**Content** `[review]`

- `content.1` Each entity shows its formatted name and icon.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Mismatch: label, helper, expanded, disabled and required are declared but not used or passed on.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that maps entities to items for `ha-items-display-editor`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
