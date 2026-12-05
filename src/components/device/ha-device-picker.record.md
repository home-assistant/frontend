---
component: Device picker
element: ha-device-picker
code:
  - src/components/device/ha-device-picker.ts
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

# Device picker

## 1. Requirements

### Purpose

`[review]`

The device picker is a field for choosing one device, with search, from all devices in the home. A device is a physical device, or a service that Home Assistant shows as a device. Think of the device a device trigger or action works on, or the device a card is about.

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with a list of devices, and offers to replace a device that was split into new devices.

### Out of scope

`[review]`

- A single value or control, like a temperature or a light.
- Picking several devices.
- Picking what an action works on.
- A field in a form built from a schema.

### Anatomy

`[review]`

1. **field**: the button that shows the value and opens the list. An `ha-generic-picker` that shows the picked device with its integration logo, name and area.
2. **option row**: integration logo, device name, area and integration name. Child devices are indented with a tree line.
3. **replaced alert**: a warning `ha-alert` with a button to replace the device, shown below the field.
4. **label**: inside the field, above the value once a device is picked.
5. **value or placeholder**: the device name, or **Select a device** when empty.
6. **clear button**: removes the value, when the field is not required.
7. **arrow**: shows that the field opens a list.
8. **helper**: optional text below the field.
9. **list**: the popover with a search field and the devices.

### Statements

**Function** `[review]`

- `function.1` Picks one device. The list can be filtered by domain, device class, device and entity.
- `function.2` When the picked device no longer exists because it was split into several devices, it offers to replace it.
- `function.3` Selecting the field opens a searchable list of devices.

**Variants** `[review]`

- `variant.1` With a helper: a helper below the field explains the choice.

**States** `[review]`

- `state.1` Replaced: the field shows a swap icon and a device replaced text instead of the unknown state.
- `state.2` Not found: a picked device that isn't in the registry and has no replacement shows its ID.
- `state.3` Unknown: when the value is a device that does not exist, like one that was removed, the field turns to the quiet warning colour and shows **Unknown device selected**.
- `state.4` Disabled: the field is dimmed and can't be opened.
- `state.5` Hover and pressed: the field shows a ripple.
- `state.6` Focus: the line at the bottom of the field gets thicker, in the primary colour.

**Behaviour** `[review]`

- `behaviour.1` Child devices are listed under their parent. While searching, matches keep that nested order instead of the relevance order.
- `behaviour.2` With one replacement, the button sets it straight away. With more, it opens a dialog to choose one.
- `behaviour.3` Replacements are limited to devices that pass the picker's filters, and to the caller's list when one is given.
- `behaviour.4` `open()` opens the list.
- `behaviour.5` When the list opens, focus moves to its search field.
- `behaviour.6` Typing filters the list as people type.
- `behaviour.7` Picking a device closes the list. The new value is reported once the list has closed.
- `behaviour.8` On a small screen, the list opens as a bottom sheet instead of a popover.

**Content** `[review]`

- `content.1` The placeholder, empty, no match, unknown and replacement texts are localised.
- `content.2` The alert names the replacement device and its integration when there is only one.
- `content.3` The empty field shows **Select a device**.
- `content.4` When nothing matches, the list says **No devices found for** the search term. When there are no devices, it says **No devices available**.

**Accessibility** `[review]`

- `accessibility.1` Integration logos have an empty `alt`, so they are skipped by screen readers.
- `accessibility.2` Tab moves focus to the field, and to the clear button when there is one. A disabled field is skipped.
- `accessibility.3` Enter or Space on the field opens the list.
- `accessibility.4` Arrow down and Arrow up move through the devices. Home and End jump to the first or last device. Page up and Page down move a page through the list.
- `accessibility.5` Enter picks the highlighted device. While searching, the top match is highlighted. With only one option in the list, Enter picks it.
- `accessibility.6` Escape closes the list.
- `accessibility.7` Focus on the field has no separate focus ring.
- `accessibility.8` While the list is open as a popover, focus stays inside it.
- `accessibility.9` In the list, focus stays in the search field while the arrow keys move the highlight.
- `accessibility.10` The field fills the width it gets.
- `accessibility.11` The field is announced as a button, named by its label and the device in it.
- `accessibility.12` The list is announced as a dialog with a list of options, and the picked device as selected.
- `accessibility.13` The clear button is announced as "Clear", in the language of the user.

**Integration** `[review]`

- `integration.1` Gets states, registries, localisation, theme, the API and the connection from context, not from `hass`.
- `integration.2` Loads config entries on first update, to show integration logos.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-generic-picker`, `ha-tree-indicator`, `ha-alert` and `ha-button`. No custom properties of its own.
- Mismatch: `createDomains` is declared as a property but the component never reads it.

## 4. Usage

`[review]`

**When to use**

- Choosing exactly one device.
- Fields where the device itself matters, not one of its values or controls.

**Use something else**

- A single value or control, like a temperature or a light: the entity picker (`src/components/entity/ha-entity-picker.record.md`). Most automations and cards work on entities, not devices.
- Picking several devices: the device selector (`src/components/ha-selector/ha-selector-device.record.md`), which can allow more than one.
- Picking what an action works on: the target selector (`src/components/ha-selector/ha-selector-target.record.md`). It accepts devices, but also entities, areas, floors and labels.
- A field in a form: the device selector in a form (`src/components/ha-form/ha-form.record.md`). The form renders the picker.
- Picking one area: the area picker (`src/components/ha-area-picker.record.md`).

**Guidelines**

- Only offer devices that make sense for the field. A field for a speaker should not list thermostats.
- Say in the label what the device is for. Don't offer every device in the home under a generic label.
- Add a helper below the field when the choice needs explaining.
- Prefer an entity over a device when people care about a single value or control.

## 5. Decision log

| Date          | Decision                                                                                   | Reason                                                                                                                                                                 | By                |
| ------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Search results keep the nested order                                                       | Relevance ranking would pull a child above its parent, which often only matches through its children. The last child is worked out again so the tree lines stay right. | code comment      |
| before record | The split map is fetched when the picked device isn't in the registry                      | It might be an old composite device that was split, so the picker can offer to replace it.                                                                             | code comment      |
| before record | Replacement candidates are filtered by the picker's filters                                | Usually exactly one of the split devices matches.                                                                                                                      | code comment      |
| before record | A replaced device shows a replaced text instead of a name                                  | The removed device has no name left. The alert names the replacements.                                                                                                 | code comment      |
| before record | The replacement is only worked out when the picked device is missing and known to be split | So the full item list isn't computed on every render.                                                                                                                  | code comment      |
| before record | The alert names the integration                                                            | Split devices all keep the old device's name, so the integration tells them apart.                                                                                     | code comment      |
| before record | Migrated from the contributors site                                                        | [Device picker](https://contributors.home-assistant.io/design/components/device-picker/), contributors site commit `270b5a8`                                           | contributors site |
