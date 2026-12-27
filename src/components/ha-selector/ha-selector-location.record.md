---
component: Location selector
element: ha-selector-location
code:
  - src/components/ha-selector/ha-selector-location.ts
figma: "[open]"
related:
  - src/components/map/ha-locations-editor.record.md
  - src/components/ha-form/ha-form.record.md
  - src/components/input/ha-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Location selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Combines an address search, a map from `ha-locations-editor` and coordinate fields in `ha-form`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text at the top.
2. **address search**: a field with a search icon and a search button, or a spinner while searching.
3. **results**: a list of found places, or a no results text.
4. **status**: a visually hidden live region.
5. **attribution**: the OpenStreetMap notice with links.
6. **map**: a marker, with an optional radius, or a spinner until the config is loaded.
7. **coordinates**: latitude and longitude fields, and a radius field when the selector asks for it.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Radius: off, editable or read-only, set by the selector.

**States** `[review]`

- `state.1` Searching: the field is read-only and the button becomes a spinner.
- `state.2` Search error: an error alert shows.

**Behaviour** `[review]`

- `behaviour.1` Enter in the address field or the search button searches OpenStreetMap in the user's language, for up to three places.
- `behaviour.2` Enter is stopped from reaching the form around it.
- `behaviour.3` Typing clears earlier results and errors.
- `behaviour.4` Picking a place sets latitude and longitude, returns focus to the field when focus was in the list, and fits the map to the marker.
- `behaviour.5` Clicking the map places the pin. Moving the pin or the radius updates the value. The radius is rounded.
- `behaviour.6` Without a value, the home location is used, without firing a change.

**Content** `[review]`

- `content.1` The marker shows the selector's icon, else the initials of its name, else a map marker.

**Accessibility** `[review]`

- `accessibility.1` The live region announces the number of results and the picked place.
- `accessibility.2` The results list has a localised accessible name.
- `accessibility.3` Mismatch: disabled isn't passed to the map and the marker is always editable, so the location can still change on the map while disabled.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `location` selector type.
- `integration.2` Sends the search text to OpenStreetMap.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders the search, `ha-locations-editor` and `ha-form`. It reads the zone radius colour from the theme. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
