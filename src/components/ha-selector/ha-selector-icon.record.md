---
component: Icon selector
element: ha-selector-icon
code:
  - src/components/ha-selector/ha-selector-icon.ts
figma: "[open]"
related:
  - src/components/ha-icon-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Icon selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-icon-picker`.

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

- `behaviour.1` The placeholder comes from the selector, else from the icon attribute of the entity in the context, else from the computed entity icon.
- `behaviour.2` With an entity but no placeholder, the entity's state icon shows at the start of the field.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `icon` selector type.
- `integration.2` Reads the entity, registries, config and connection from context.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-icon-picker` and works out the placeholder with an async task. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
