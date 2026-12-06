---
component: UI state content selector
element: ha-selector-ui_state_content
code:
  - src/components/ha-selector/ha-selector-ui-state-content.ts
figma: "[open]"
related:
  - src/components/entity/ha-entity-state-content-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# UI state content selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-entity-state-content-picker`.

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
- `behaviour.2` The selector can allow the name and context options.
- `behaviour.3` `[open]` The selector can allow choosing other entities and their attributes. This option is enabled by the tile card editor and defaults to off for other callers.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `ui_state_content` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-entity-state-content-picker` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
