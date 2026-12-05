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
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Device picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with a list of devices, and offers to replace a device that was split into new devices.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: an `ha-generic-picker` that shows the picked device with its integration logo, name and area.
2. **option row**: integration logo, device name, area and integration name. Child devices are indented with a tree line.
3. **replaced alert**: a warning `ha-alert` with a button to replace the device, shown below the field.

### Statements

**Function** `[review]`

- `function.1` Picks one device. The list can be filtered by domain, device class, device and entity.
- `function.2` When the picked device no longer exists because it was split into several devices, it offers to replace it.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Replaced: the field shows a swap icon and a device replaced text instead of the unknown state.
- `state.2` Not found: a picked device that isn't in the registry and has no replacement shows its ID.

**Behaviour** `[review]`

- `behaviour.1` Child devices are listed under their parent. While searching, matches keep that nested order instead of the relevance order.
- `behaviour.2` With one replacement, the button sets it straight away. With more, it opens a dialog to choose one.
- `behaviour.3` Replacements are limited to devices that pass the picker's filters, and to the caller's list when one is given.
- `behaviour.4` `open()` opens the list.

**Content** `[review]`

- `content.1` The placeholder, empty, no match, unknown and replacement texts are localised.
- `content.2` The alert names the replacement device and its integration when there is only one.

**Accessibility** `[review]`

- `accessibility.1` Integration logos have an empty `alt`, so they are skipped by screen readers.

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

`[open]`

## 5. Decision log

| Date          | Decision                                                                                   | Reason                                                                                                                                                                 | By           |
| ------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Search results keep the nested order                                                       | Relevance ranking would pull a child above its parent, which often only matches through its children. The last child is worked out again so the tree lines stay right. | code comment |
| before record | The split map is fetched when the picked device isn't in the registry                      | It might be an old composite device that was split, so the picker can offer to replace it.                                                                             | code comment |
| before record | Replacement candidates are filtered by the picker's filters                                | Usually exactly one of the split devices matches.                                                                                                                      | code comment |
| before record | A replaced device shows a replaced text instead of a name                                  | The removed device has no name left. The alert names the replacements.                                                                                                 | code comment |
| before record | The replacement is only worked out when the picked device is missing and known to be split | So the full item list isn't computed on every render.                                                                                                                  | code comment |
| before record | The alert names the integration                                                            | Split devices all keep the old device's name, so the integration tells them apart.                                                                                     | code comment |
