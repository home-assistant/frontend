---
component: Entity name selector
element: ha-selector-entity_name
code:
  - src/components/ha-selector/ha-selector-entity-name.ts
figma: "[open]"
related:
  - src/components/entity/ha-entity-name-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity name selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-entity-name-picker`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The entity comes from the selector, else from the context.
- `behaviour.2` Custom names are allowed unless the selector turns them off.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `entity_name` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-entity-name-picker` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
