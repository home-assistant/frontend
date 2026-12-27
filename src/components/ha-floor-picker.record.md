---
component: Floor picker
element: ha-floor-picker
code:
  - src/components/ha-floor-picker.ts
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

# Floor picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`. Picks one floor, and can create a new one.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: the picker field with the floor icon and name.
2. **floor row**: a list row with the floor icon and name.
3. **add row**: a row to add a new floor, with a plus icon.

### Statements

**Function** `[review]`

- `function.1` Lists floors. It can show only floors with areas that hold matching devices or entities, by domain, device class or a filter function.
- `function.2` Floors can be excluded by id.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled and required are passed to the generic picker.
- `state.2` Mismatch: for a value that isn't a known floor, the field shows a generic icon and an empty name, because the name is read from the missing floor.

**Behaviour** `[review]`

- `behaviour.1` A search matches the floor name, its aliases and its id.
- `behaviour.2` The add row suggests the typed name when no floor has that name. Picking it opens the floor detail dialog.
- `behaviour.3` After a new floor is created, the chosen areas are moved to it and the floor is picked once it appears in the registry.
- `behaviour.4` When creating fails, an alert shows the error.

**Content** `[review]`

- `content.1` The placeholder, empty and not-found texts are localised. The not-found text shows the search term in bold.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Opens the floor detail dialog from `src/panels/config/areas`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker` and gives it the items, the row and value renderers, and the search keys. It reads the registries, states and the API from context.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
