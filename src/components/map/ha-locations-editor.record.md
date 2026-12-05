---
component: Locations editor
element: ha-locations-editor
code:
  - src/components/map/ha-locations-editor.ts
figma: "[open]"
related:
  - src/components/map/ha-map.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Locations editor

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Wraps `ha-map` to show locations that can be moved and zones whose radius can be changed.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **map**: an `ha-map` with the editable locations.
2. **markers**: a zone marker for locations with a radius, or a named icon for the others.
3. **notice**: a warning `ha-alert` over the map when editing isn't available.
4. **helper**: optional helper text below the map.

### Statements

**Function** `[review]`

- `function.1` Shows locations on a map and reports moves, radius changes and marker clicks to the caller.

**Variants** `[review]`

- `variant.1` Pin on click: clicking the map moves the first location there.
- `variant.2` Each location can be movable, resizable or clickable on its own.

**States** `[review]`

- `state.1` Editing unavailable: when the map can't edit, the locations are static and a localised notice shows, if any location is editable.

**Behaviour** `[review]`

- `behaviour.1` When one location moves out of view, the map pans to it.
- `behaviour.2` Longitudes outside the normal range are brought back into it.
- `behaviour.3` Zooming to a zone fits its whole circle. Zooming to a point uses the given zoom.
- `behaviour.4` It doesn't change its locations itself. The caller passes the new locations back.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Gets the theme and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-map`, `ha-alert` and `ha-input-helper-text`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                | Reason                                                                                        | By           |
| ------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------ |
| before record | Marker elements are rebuilt when the theme changes      | They bake in theme colours. Only the themes are read from context, to avoid other re-renders. | code comment |
| before record | Marker elements are reused while unchanged              | So `ha-map` moves markers instead of rebuilding them.                                         | code comment |
| before record | Zooming to a zone is only capped by the map's maximum   | So even a small zone is fitted.                                                               | code comment |
| before record | The notice sits over the map, clear of the zoom control | So a host with a fixed height still shows it.                                                 | code comment |
