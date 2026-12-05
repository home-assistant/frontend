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

1. **field**: the button that shows the value and opens the list.
2. **label**: inside the field, **Area** by default.
3. **value**: the icon and name of the area, with its floor below it.
4. **clear button**: removes the value, when the field is not required.
5. **arrow**: shows that the field opens a list.
6. **helper**: optional text below the field.
7. **list**: the popover with a search field and the areas, and at the end the option to add a new area.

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
- `state.4` Disabled: the field is dimmed and can't be opened.
- `state.5` Hover and pressed: the field shows a ripple.
- `state.6` Focus: the line at the bottom of the field gets thicker, in the primary colour.

**Behaviour** `[review]`

- `behaviour.1` While searching, the add option suggests the search text as the new name, unless an area with that name exists.
- `behaviour.2` Adding opens the area detail dialog. The new area is selected once it is in the area list.
- `behaviour.3` A failed create shows an alert dialog.
- `behaviour.4` The filters look at the entities in an area, and at the entities of the devices in it.
- `behaviour.5` When the list opens, focus moves to its search field.
- `behaviour.6` Typing filters the list as people type.
- `behaviour.7` Picking an area closes the list. The new value is reported once the list has closed.
- `behaviour.8` On a small screen, the list opens as a bottom sheet instead of a popover.

**Content** `[review]`

- `content.1` The selected value shows the area icon, or a default area icon.

**Accessibility** `[review]`

- `accessibility.1` Tab moves focus to the field, and to the clear button when there is one. A disabled field is skipped.
- `accessibility.2` Enter or Space on the field opens the list.
- `accessibility.3` Arrow down and Arrow up move through the areas. Home and End jump to the first or last area. Page up and Page down move a page through the list.
- `accessibility.4` Enter picks the highlighted area. While searching, the top match is highlighted. With only one option in the list, Enter picks it.
- `accessibility.5` Escape closes the list.
- `accessibility.6` Focus on the field has no separate focus ring.
- `accessibility.7` While the list is open as a popover, focus stays inside it.
- `accessibility.8` In the list, focus stays in the search field while the arrow keys move the highlight.
- `accessibility.9` The field fills the width it gets.
- `accessibility.10` The field is announced as a button, named by its label and the area in it. When the picked area is on a floor, the name is the area and floor name.
- `accessibility.11` The list is announced as a dialog with a list of options, and the picked area as selected.
- `accessibility.12` The clear button is announced as "Clear", in the language of the user.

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

| Date          | Decision                            | Reason                                                                                                                   | By                |
| ------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| before record | Migrated from the contributors site | [Area picker](https://contributors.home-assistant.io/design/components/area-picker/), contributors site commit `270b5a8` | contributors site |
