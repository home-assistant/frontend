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
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Entity picker

## 1. Requirements

### Purpose

`[review]`

The entity picker is a field for choosing one entity, with search, from all entities in the home: the light a card shows, the sensor a helper reads from, or the entity an automation watches. Each entity shows its device and area as context, so people can tell two lamps called **Ceiling** apart.

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with a list of entities.

### Out of scope

`[review]`

- Picking several entities.
- Picking what an action works on.
- Picking a device instead of one of its entities.
- A field in a form built from a schema.

### Anatomy

`[review]`

1. **field**: shows the picked entity with its state badge, name and context.
2. **option row**: state badge or icon, name, context and the integration name or the entity ID.
3. **create options**: extra rows at the end to create a new helper.
4. **label**: above the field.
5. **value or placeholder**: the state icon and name of the entity, with its device and area, or **Select an entity** when empty.
6. **list**: the popover with a search field and the entities.

The field, clear button, arrow, helper and the keys of the list are those of the generic picker (`src/components/ha-generic-picker.record.md`).

### Statements

**Function** `[review]`

- `function.1` Picks one entity. The list can be filtered by domain, device class, unit, entity and a filter function.
- `function.2` Extra options can be listed before the entities. Their value doesn't need to be an entity ID.
- `function.3` Create options open the helper dialog for a domain and pick the new entity when it appears.

**Variants** `[review]`

- `variant.1` Add button: the field shows as an add button and never shows a value.
- `variant.2` Show entity ID: option rows show the entity ID instead of the integration name. The user's profile setting can turn this on too.
- `variant.3` Add button: selecting an entity reports it, so it can be added to a list. The button label is **Add entity** by default, and can be changed.
- `variant.4` Custom entity IDs: the picker can accept a typed entity ID that does not exist yet. The typed value must look like an entity ID.
- `variant.5` With a helper: a helper below the field explains the choice.

**States** `[review]`

- `state.1` Not found: a value with no entity shows a generic shape icon and the ID.
- `state.2` Unknown: when the value is an entity that does not exist, like one that was removed, the field turns to the quiet warning colour and shows **Unknown entity selected**. People can then pick another entity, or clear the field.

**Behaviour** `[review]`

- `behaviour.1` When there is related context, related entities are listed first and the list isn't sorted again.
- `behaviour.2` An exact match on the entity ID is moved to the top of the search results.
- `behaviour.3` Values that aren't valid entity IDs or extra options are ignored.
- `behaviour.4` Fires a change event after the value changes.
- `behaviour.5` `open()` opens the list.

**Content** `[review]`

- `content.1` The placeholder, add, unknown, no match and create texts are localised.
- `content.2` Loads title translations on first update so they are ready when the list opens.
- `content.3` The empty field shows **Select an entity**.
- `content.4` When nothing matches, the list says **No entities found for** the search term.

**Accessibility** `[review]`

- `accessibility.10` The field is announced as a button, named by its label and the entity in it.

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

`[review]`

**When to use**

- Choosing exactly one entity.
- A custom editor outside of a form. In most places, the entity picker arrives through the entity selector.

**Use something else**

- Picking several entities: the entity selector (`src/components/ha-selector/ha-selector-entity.record.md`), which can allow more than one. It shows a picker per entity, and below them a picker for the next one, which turns into an **Add entity** button once the list has an entity.
- Picking what an action works on, like the lights to turn on: the target selector (`src/components/ha-selector/ha-selector-target.record.md`). It accepts entities, devices, areas, floors and labels in one field.
- Picking a device instead of one of its entities: the device picker (`src/components/device/ha-device-picker.record.md`).
- A field in a form: don't place the picker yourself. Use the entity selector in a form (`src/components/ha-form/ha-form.record.md`), and the form renders the picker.
- Picking one area: the area picker (`src/components/ha-area-picker.record.md`).

**Guidelines**

- Only show the entities that make sense for the field. A card that controls lights should only offer lights.
- Avoid filters so strict that people end up with an empty list and no idea why.
- Say in the label what the entity is for, like **Temperature sensor** or **Light to control**. Don't offer every entity in the home under a generic label for a field that only works with one kind.
- Add a helper below the field when the choice needs explaining.
- Show entity IDs only where people think in entity IDs, like advanced or YAML-oriented screens.

## 5. Decision log

| Date          | Decision                                                                                          | Reason                                                                                                                       | By                        |
| ------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| before record | Title translations are loaded on first update                                                     | So they are available when the list opens.                                                                                   | code comment              |
| before record | Related items float to the top while searching                                                    | They are ranked by closeness, and search relevance is kept within each rank.                                                 | code comment              |
| before record | Migrated from the contributors site                                                               | [Entity picker](https://contributors.home-assistant.io/design/components/entity-picker/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | The field, list and keyboard statements shared with the other pickers moved to the generic picker | Design review of #56520: they come from `ha-generic-picker`                                                                  | Matthias (matthiasdebaat) |
