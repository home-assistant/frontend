---
component: UI entity content selector
element: ha-selector-ui_entity_content
code:
  - src/components/ha-selector/ha-selector-ui-entity-content.ts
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

# UI entity content selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-entity-content-picker`.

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

- `behaviour.1` The entity comes from the selector, else from the entity in the context.
- `behaviour.2` The selector can limit the kinds of parts offered.
- `behaviour.3` The selector can set the default content, name or state.
- `behaviour.4` The selector can set a drag group, so fields of the same form pass chips to each other.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `ui_entity_content` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-entity-content-picker` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
