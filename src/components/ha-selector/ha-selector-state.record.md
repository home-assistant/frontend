---
component: State selector
element: ha-selector-state
code:
  - src/components/ha-selector/ha-selector-state.ts
figma: "[open]"
related:
  - src/components/entity/ha-entity-state-picker.record.md
  - src/components/entity/ha-entity-states-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# State selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-entity-state-picker`, or `ha-entity-states-picker` for more than one state.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single or multiple. Multiple can be reorderable when the selector asks for it.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The entities come from the selector, else the filter entity in the context, else the entities resolved from the target in the context.
- `behaviour.2` The attribute comes from the selector, else from the context.
- `behaviour.3` Custom values are allowed, and extra options from the selector are added.
- `behaviour.4` States listed by the selector are hidden.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `state` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Built on `LitElement`. Resolves the entities when the selector or its context changes, with the states and registries from the states and registries contexts at that moment, and renders the single or multiple state picker. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
