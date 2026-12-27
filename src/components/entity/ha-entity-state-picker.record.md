---
component: Entity state picker
element: ha-entity-state-picker
code:
  - src/components/entity/ha-entity-state-picker.ts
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

# Entity state picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with the possible states of one or more entities, or of one attribute.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Picks one state, or one value of an attribute, from the states the given entities can have.
- `function.2` Extra options are listed first.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled when no entity is given.

**Behaviour** `[review]`

- `behaviour.1` States shared by several entities are listed once.
- `behaviour.2` States can be hidden from the list.
- `behaviour.3` Custom values can be allowed.
- `behaviour.4` Fires a change event after the value changes.

**Content** `[review]`

- `content.1` States and attribute values are shown formatted and translated.
- `content.2` The default label is the attribute's name when an attribute and an entity are set, else a localised "State".

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Gets states, formatters and localisation from context, not from `hass`.
- `integration.2` Its item and label helpers are also used by `ha-entity-states-picker`.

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

| Date          | Decision                                                           | Reason                                                                                  | By           |
| ------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------ |
| before record | The default label is the attribute's name when an attribute is set | It needs an entity to get the translated name, so it falls back to "State" without one. | code comment |
