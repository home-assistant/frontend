---
component: Attribute selector
element: ha-selector-attribute
code:
  - src/components/ha-selector/ha-selector-attribute.ts
figma: "[open]"
related:
  - src/components/entity/ha-entity-attribute-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Attribute selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-entity-attribute-picker`.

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

- `behaviour.1` The entity comes from the selector, else from the filter entity in the context.
- `behaviour.2` Custom attribute names are allowed.
- `behaviour.3` When the filter entity in the context changes, a selected attribute that none of the new entities have is cleared. This only happens when the entity comes from the context.

**Content** `[review]`

- `content.1` Attributes listed by the selector are hidden.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `attribute` selector type.
- `integration.2` Reads the states of the filter entities from context.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-entity-attribute-picker` and checks the value when the context changes. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
