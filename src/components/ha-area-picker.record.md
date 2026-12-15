---
component: Area picker
element: ha-area-picker
code:
  - src/components/ha-area-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Area picker

## 1. Requirements

### Purpose

`[review]`

The area picker is a field for choosing one area: the room a device is in, the area a card shows, or the area a helper belongs to. People can also create a new area on the spot.

### Scope

`[review]`

A `LitElement` that renders `ha-generic-picker` with the areas.

### Out of scope

`[review]`

- Picking several areas.
- Picking what an action works on.
- A field in a form built from a schema.

### Anatomy

`[review]`

1. **label**: inside the field, **Area** by default.
2. **value**: the icon and name of the area, with its floor below it.
3. **list**: the popover with a search field and the areas, and at the end the option to add a new area.

The field, clear button, arrow, helper and the keys of the list are those of the generic picker (`src/components/ha-generic-picker.record.md`).

### Statements

**Function** `[review]`

- `function.1` Picks one area. Areas can be filtered by domain, device class, device, entity or a list to leave out.
- `function.2` Can create a new area from the list, unless that is turned off.
- `function.3` Selecting the field opens a searchable list of areas. Each area shows its icon and the floor it is on.

**Variants** `[review]`

- `variant.1` Label: **Area** by default. It can be set to give the field more context.
- `variant.2` Add button: the picker shows a button instead of an empty field. Once people pick an area, it shows like a regular picker.

**States** `[review]`

- `state.1` When the selected area is on a floor, the label is hidden and the floor shows as supporting text.
- `state.2` Shows a translated text when there are no areas or no matches.
- `state.3` Unknown: when the value is an area that does not exist, the field turns to the quiet warning colour and shows **Unknown area selected**.

**Behaviour** `[review]`

- `behaviour.1` While searching, the add option suggests the search text as the new name, unless an area with that name exists.
- `behaviour.2` Adding opens the area detail dialog. The new area is selected once it is in the area list.
- `behaviour.3` A failed create shows an alert dialog.
- `behaviour.4` The filters look at the entities in an area, and at the entities of the devices in it.

**Content** `[review]`

- `content.1` The selected value shows the area icon, or a default area icon.

**Accessibility** `[review]`

- `accessibility.10` The field is announced as a button, named by its label and the area in it. When the picked area is on a floor, the name is the area and floor name.

**Integration** `[review]`

- `integration.1` Opens the area detail dialog from `src/panels/config/`, so this component depends on config panel code.
- `integration.2` Mismatch: when the value isn't a known area, the headline renders the missing area object, so it stays empty instead of showing the ID.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker`. No styles of its own.

## 4. Usage

`[review]`

**When to use**

- Choosing exactly one area.
- Assigning something to an area, where the area people need might not exist yet.

**Use something else**

- Picking several areas: the area selector (`src/components/ha-selector/ha-selector-area.record.md`), which can allow more than one.
- Picking what an action works on: the target selector (`src/components/ha-selector/ha-selector-target.record.md`). It accepts areas, but also entities, devices, floors and labels.
- A field in a form: the area selector in a form (`src/components/ha-form/ha-form.record.md`). The form renders the picker.
- Picking one device: the device picker (`src/components/device/ha-device-picker.record.md`).
- Picking one entity: the entity picker (`src/components/entity/ha-entity-picker.record.md`).

**Guidelines**

- Keep the option to add an area where it helps: when people assign something to an area, the area they need might not exist yet.
- Turn the option to add an area off where creating one makes no sense, like in a filter, or when picking from areas that already have something in them.
- Set your own label when **Area** alone does not say what the area is for, like **Area of the device**.
- Use the add button in lists, where people add areas one by one.

## 5. Decision log

| Date          | Decision                                                                                          | Reason                                                                                                                   | By                        |
| ------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| before record | Migrated from the contributors site                                                               | [Area picker](https://contributors.home-assistant.io/design/components/area-picker/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | The field, list and keyboard statements shared with the other pickers moved to the generic picker | Design review of #56520: they come from `ha-generic-picker`                                                              | Matthias (matthiasdebaat) |
