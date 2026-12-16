---
component: Entity selector
element: ha-selector-entity
code:
  - src/components/ha-selector/ha-selector-entity.ts
figma: "[open]"
related:
  - src/components/entity/ha-entity-picker.record.md
  - src/components/entity/ha-entities-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-entity-picker`, or `ha-entities-picker` for more than one entity.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single: one entity, with extra options when the selector has them.
- `variant.2` Multiple: a list of entities, reorderable when the selector asks for it.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Filters from the selector limit the entities shown, along with include and exclude lists.
- `behaviour.2` An integration filter needs entity sources and a device integration filter needs config entries. Nothing renders until the needed data arrives. Both load again after a reconnect.
- `behaviour.3` When the selector switches between single and multiple, the value is converted to one item or a list and the change is fired.
- `behaviour.4` The domains a new entity can be created in follow from the selector.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `entity` selector type.
- `integration.2` `ha-selector` converts the older entity selector format before it gets here.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that picks the single or multiple entity picker, loads the data its filters need and builds a memoised filter function. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                         | Reason                                                  | By           |
| ------------- | ---------------------------------------------------------------- | ------------------------------------------------------- | ------------ |
| before record | A failed config entry load keeps what it had, or uses no entries | The picker still renders, and a reconnect fetches again | code comment |
