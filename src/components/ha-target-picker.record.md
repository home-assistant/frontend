---
component: Target picker
element: ha-target-picker
code:
  - src/components/ha-target-picker.ts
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

# Target picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that picks the targets of an action: entities, devices, areas, floors and labels. Built on `ha-generic-picker` for adding, and on the parts in `target-picker/` for the picked items.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **item groups**: the picked targets, one group per type: entities, devices, areas with floors, and labels.
2. **exclusion lists**: exclusions that sit under no target, and exclusions that have no effect.
3. **add picker**: an `ha-generic-picker` with sections per type and an add button.
4. **exclude picker**: an optional second picker with an exclude button.

### Statements

**Function** `[review]`

- `function.1` Adds, replaces and removes targets of five types.
- `function.2` Can offer to exclude things from the target again. Exclusions already in the value are always shown.
- `function.3` Opens a details dialog for a picked target, where exclusions can be edited.
- `function.4` Can offer to create a new helper of given domains and adds the new entity once it exists.
- `function.5` Offers a fix when a picked device is missing from the registry, because it may be a legacy composite device that was split.

**Variants** `[review]`

- `variant.1` Primary entities only: leaves out secondary entities.
- `variant.2` With exclude: shows the exclude picker next to the add picker, once something is included.

**States** `[review]`

- `state.1` Disabled: both pickers are disabled and exclusions can't be edited.
- `state.2` Empty: only the add picker shows.

**Behaviour** `[review]`

- `behaviour.1` The add picker has sections for entities, devices, areas and labels. Searching is fuzzy.
- `behaviour.2` Devices are listed with their child devices nested under them, and areas under their floor, with a tree indicator.
- `behaviour.3` Picking a floor or a parent device leaves out what it already contains.
- `behaviour.4` Adding something on purpose takes it out of the exclusions.
- `behaviour.5` The exclude picker only offers what overlaps with what the target includes.
- `behaviour.6` Values can be limited by domain, device class, device filter and entity filter. A separate active filter only narrows the counts.

**Content** `[review]`

- `content.1` Rows show an icon, entity picture or brand icon, a name, supporting text and the domain name.
- `content.2` With the user's entity ID setting on, entity rows also show the entity ID.
- `content.3` All texts are localised.

**Accessibility** `[review]`

- `accessibility.1` Brand icons in the rows have an empty alt text.

**Integration** `[review]`

- `integration.1` Depends on dashboard and config code: the helper dialog and helper domains come from `src/panels/config/helpers/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-target-picker-item-group` parts and one or two `ha-generic-picker`s. It reads registries, states, config and theme from context. No theme-facing custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                      | Reason                                                                                                   | By           |
| ------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The composite split map is only fetched when a picked device is missing       | It might be a legacy composite device that was split, and the map lets the picker offer a fix            | code comment |
| before record | What the target includes is only resolved when the exclude picker opens       | Without an exclusion yet it is only needed then, so the picker only offers what would take something out | code comment |
| before record | The exclude picker hides included items except devices                        | Child devices of an included device can still be excluded on their own                                   | code comment |
| before record | Adding a target removes it from the exclusions                                | Something added on purpose shouldn't stay excluded                                                       | code comment |
| before record | Child devices of a picked parent are left out of the list                     | A picked parent device already targets its children, the same as a picked floor and its areas            | code comment |
| before record | Devices keep the nested order from the device list instead of a sorted search | Sorting would separate children from their parent                                                        | code comment |
| before record | The tree flags are worked out again after filtering                           | So the last visible child of each parent draws its end connector                                         | code comment |
| before record | The row renderer is recreated when the brands token arrives                   | So open lists redraw the brand icons                                                                     | code comment |
