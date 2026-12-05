---
component: Area picker
element: ha-area-picker
code:
  - src/components/ha-area-picker.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Area picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders `ha-generic-picker` with the areas.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Picks one area. Areas can be filtered by domain, device class, device, entity or a list to leave out.
- `function.2` Can create a new area from the list, unless that is turned off.

**Variants**

`[open]`

**States** `[review]`

- `state.1` When the selected area is on a floor, the label is hidden and the floor shows as supporting text.
- `state.2` Shows a translated text when there are no areas or no matches.

**Behaviour** `[review]`

- `behaviour.1` While searching, the add option suggests the search text as the new name, unless an area with that name exists.
- `behaviour.2` Adding opens the area detail dialog. The new area is selected once it is in the area list.
- `behaviour.3` A failed create shows an alert dialog.

**Content** `[review]`

- `content.1` The selected value shows the area icon, or a default area icon.

**Accessibility**

`[open]`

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

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
