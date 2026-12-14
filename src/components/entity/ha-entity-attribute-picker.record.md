---
component: Entity attribute picker
element: ha-entity-attribute-picker
code:
  - src/components/entity/ha-entity-attribute-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity attribute picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with the attributes of one or more entities.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Picks one attribute from the given entities. Attributes shared by several entities are listed once.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled when no entity is given.

**Behaviour** `[review]`

- `behaviour.1` Attributes can be hidden from the list.
- `behaviour.2` Custom values can be allowed.
- `behaviour.3` Fires a change event after the value changes.

**Content** `[review]`

- `content.1` Attribute names are shown with their translated names.
- `content.2` The default label is localised.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Gets entity states, formatters and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
