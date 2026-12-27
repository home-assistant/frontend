---
component: Entity states picker
element: ha-entity-states-picker
code:
  - src/components/entity/ha-entity-states-picker.ts
figma: "[open]"
related:
  - src/components/entity/ha-entity-state-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity states picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Picks several states, with a stack of `ha-entity-state-picker` fields or with a chip selector.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **picked states**: one `ha-entity-state-picker` for each picked state.
2. **add field**: an empty `ha-entity-state-picker` at the end.

### Statements

**Function** `[review]`

- `function.1` Picks a list of states for the given entities, or values of one attribute.

**Variants** `[review]`

- `variant.1` Reorder: renders a multiple select selector with chips that can be reordered, instead of the stack of fields.

**States** `[review]`

- `state.1` Any state: when the any state value is picked, the add field is hidden. In the reorder variant, only the picked options are offered and custom values are turned off.
- `state.2` Disabled when no entity is given, in the reorder variant.
- `state.3` Disabled with a value: the add field is hidden and the helper moves to the last field.

**Behaviour** `[review]`

- `behaviour.1` Each field leaves out the states picked in the other fields.
- `behaviour.2` Clearing a field removes that state from the list.
- `behaviour.3` Required only applies to the add field, and only while no state is picked.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Uses the item and label helpers from `ha-entity-state-picker`.
- `integration.2` Gets states, formatters and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-entity-state-picker` fields, or `ha-selector-select` in the reorder variant. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
