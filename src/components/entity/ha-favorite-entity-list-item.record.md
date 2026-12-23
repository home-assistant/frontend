---
component: Favourite entity list item
element: ha-favorite-entity-list-item
code:
  - src/components/entity/ha-favorite-entity-list-item.ts
figma: "[open]"
related:
  - src/components/entity/ha-favorites-editor.record.md
  - src/components/ha-settings-row.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Favourite entity list item

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Internal part of `ha-favorites-editor`, not for direct use. One row in the editor, built on `ha-settings-row`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **badge**: a `state-badge` for the entity.
2. **heading**: the entity name.
3. **description**: optional context, such as device and area.
4. **delete button**: an icon button at the end.

### Statements

**Function** `[review]`

- `function.1` Shows one favourite entity and lets the user remove it.

**Variants**

`[open]`

**States** `[review]`

- `state.1` When the entity doesn't exist, the row shows the entity ID and no description.

**Behaviour** `[review]`

- `behaviour.1` The delete button fires an event with the row's index. The parent removes the entity.

**Content** `[review]`

- `content.1` The name and description are cut off with an ellipsis on one line.

**Accessibility** `[review]`

- `accessibility.1` The delete button has a localised accessible name, but it doesn't name the entity.

**Integration** `[review]`

- `integration.1` Gets entity state, registries and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-settings-row`, `state-badge` and `ha-icon-button`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
