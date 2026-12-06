---
component: Entity picker
element: ha-entity-picker
code:
  - src/components/entity/ha-entity-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
  - src/components/entity/state-badge.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with a list of entities.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: shows the picked entity with its state badge, name and context.
2. **option row**: state badge or icon, name, context and the integration name or the entity ID.
3. **create options**: extra rows at the end to create a new helper.

### Statements

**Function** `[review]`

- `function.1` Picks one entity. The list can be filtered by domain, device class, unit, entity and a filter function.
- `function.2` Extra options can be listed before the entities. Their value doesn't need to be an entity ID.
- `function.3` Create options open the helper dialog for a domain and pick the new entity when it appears.

**Variants** `[review]`

- `variant.1` Add button: the field shows as an add button and never shows a value.
- `variant.2` Show entity ID: option rows show the entity ID instead of the integration name. The user's profile setting can turn this on too.

**States** `[review]`

- `state.1` Not found: a value with no entity shows a generic shape icon and the ID.

**Behaviour** `[review]`

- `behaviour.1` When there is related context, related entities are listed first and the list isn't sorted again.
- `behaviour.2` An exact match on the entity ID is moved to the top of the search results.
- `behaviour.3` Values that aren't valid entity IDs or extra options are ignored.
- `behaviour.4` Fires a change event after the value changes.
- `behaviour.5` `open()` opens the list.

**Content** `[review]`

- `content.1` The placeholder, add, unknown, no match and create texts are localised.
- `content.2` Loads title translations on first update so they are ready when the list opens.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Depends on `src/panels/config/helpers/` for the helper dialog and helper domain names.
- `integration.2` Gets states, registries, localisation, config and related context from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker` with `state-badge` in its rows. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                       | Reason                                                                       | By           |
| ------------- | ---------------------------------------------- | ---------------------------------------------------------------------------- | ------------ |
| before record | Title translations are loaded on first update  | So they are available when the list opens.                                   | code comment |
| before record | Related items float to the top while searching | They are ranked by closeness, and search relevance is kept within each rank. | code comment |
