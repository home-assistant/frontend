---
component: Entity name selector
element: ha-selector-entity_name
code:
  - src/components/ha-selector/ha-selector-entity-name.ts
figma: "[open]"
related:
  - src/components/entity/ha-entity-content-picker.record.md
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

Wraps `ha-entity-content-picker`, limited to names and custom text.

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
- `behaviour.2` Custom text is allowed unless the selector turns it off.
- `behaviour.3` Without a value, the default name of the entity shows.
- `behaviour.4` The value keeps the name format: a text for a single custom text, a single name for one part, a list otherwise, and an empty text when everything is removed.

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

A `LitElement` that renders `ha-entity-content-picker` and converts the value between the name format and the content format. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
