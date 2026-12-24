---
component: Map
element: ha-map
code:
  - src/components/map/ha-map.ts
figma: "[open]"
related:
  - src/components/map/ha-entity-marker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Map

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ReactiveElement`, not `LitElement`. Draws entities, zones, history paths and editable locations with a map engine: a vector engine, with Leaflet as the fallback.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **map**: the engine's map, with zoom control, attribution and an optional scale.
2. **entity markers**: `ha-entity-marker` elements with picture, icon or label.
3. **zones**: zone markers and circles.
4. **accuracy circles**: around entity markers.
5. **cluster bubbles**: groups of nearby avatars, with a count when there are more.
6. **paths**: history trails with a marker and a tooltip at their last point.
7. **editable locations**: draggable markers and circles with a movable centre and a radius handle.

### Statements

**Function** `[review]`

- `function.1` Shows entity locations, zones and history paths on a map.
- `function.2` Draws editable locations for `ha-locations-editor`.

**Variants** `[review]`

- `variant.1` Each entity can label its marker with its name, state, an attribute or its icon.
- `variant.2` Cluster markers: on by default.
- `variant.3` Auto fit, fit zones, interactive zones, render passive zones, scale ruler and zoom control position.
- `variant.4` Theme mode and map style choose the light or dark map.

**States** `[review]`

- `state.1` Loading: until the engine has drawn its first frame. A fallback timer ends it if no frame is ever reported.
- `state.2` Editing available or not: the Leaflet fallback can't edit, so editable locations are static.

**Behaviour** `[review]`

- `behaviour.1` Fires a map click only for single clicks, not for the clicks of a double click zoom.
- `behaviour.2` The first fit jumps to the content. Later fits animate.
- `behaviour.3` Fitting waits until the map has a size.
- `behaviour.4` Same-zone markers share one bubble until zooming spreads them out. A selected marker leaves its bubble.
- `behaviour.5` An expanded cluster bubble wraps into rows to fit the map.
- `behaviour.6` Paths that cross the antimeridian are split so they don't cross the whole map.
- `behaviour.7` Activatable editable locations respond to click, Enter and Space. A drag that ends in a click doesn't count as a click.
- `behaviour.8` If the vector engine can't start, the map is rebuilt on Leaflet.
- `behaviour.9` A fit of entity markers and editable locations without a radius covers the shortest arc between them, across the antimeridian when that is shorter.
- `behaviour.10` A fit that includes zones or radii covers them at their own longitudes, so with zones on both sides of the antimeridian it spans the whole map.
- `behaviour.11` Later fits move the short way, across the antimeridian when that is shorter.
- `behaviour.12` Entity markers, accuracy circles and zones show on the part of the map in view, also after a move across the antimeridian.
- `behaviour.13` On Leaflet, paths stay where they were first drawn, so after a move across the antimeridian a trail can be out of view while its entity marker shows.
- `behaviour.14` A cluster bubble sits in the middle of its members, across the antimeridian too, whatever their order.
- `behaviour.15` A location counts as in view when it shows on the map, also across the antimeridian.
- `behaviour.16` `[open]` Cluster bubbles give each avatar the width of its label and wrap the avatars by those widths.

**Content** `[review]`

- `content.1` Location titles, radius handle labels and path tooltips are localised and formatted.
- `content.2` Path tooltip HTML is cleaned before it is shown.

**Accessibility** `[review]`

- `accessibility.1` Markers are buttons. An unnamed editable location still gets a localised name.
- `accessibility.2` In an expanded cluster bubble, each avatar can be reached on its own.
- `accessibility.3` Titled editable locations with their own element get an `ha-tooltip`.

**Integration** `[review]`

- `integration.1` Gets states, config, UI, localisation, formatters and the connection from context, not from `hass`.
- `integration.2` Only maps that draw entities ask for the entity registry.
- `integration.3` Map card label modes are defined here.
- `integration.4` Redraws only when one of its entities, or a zone that one of its people or trackers is in, changes.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `ReactiveElement` that drives a map engine from `src/common/map/`. Each engine is a separate chunk.
- Entity marker parts are exported on the host, both generically and per entity.
- Text labels are measured with a hidden probe inside the map container, which has the markers' font, so the engines get each marker's width before placing it.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                          | Reason                                                                                                                                                                                                                           | By           |
| ------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Each engine is its own chunk                                                                      | A map only downloads the engine it uses.                                                                                                                                                                                         | code comment |
| before record | A timer ends loading if the engine never reports a drawn frame                                    | So it doesn't leave an empty card.                                                                                                                                                                                               | code comment |
| before record | Map clicks fire only for single clicks                                                            | Not for the two clicks of a double click zoom.                                                                                                                                                                                   | code comment |
| before record | Fitting is deferred until the map has a size                                                      | Before layout the size is zero and the zoom would collapse to the minimum.                                                                                                                                                       | code comment |
| before record | An explicit fit wins over an auto fit while waiting                                               | It is user intent.                                                                                                                                                                                                               | code comment |
| before record | Theme map colours are collected from custom properties                                            | WebGL can't read CSS custom properties, so they are rebuilt into the style.                                                                                                                                                      | code comment |
| before record | Marker elements survive redraws                                                                   | So unchanged entities keep their DOM.                                                                                                                                                                                            | code comment |
| before record | Editable locations are reconciled by ID                                                           | So updates move handles instead of recreating them.                                                                                                                                                                              | code comment |
| before record | Paths are split at the antimeridian                                                               | To avoid a line drawn across the whole map.                                                                                                                                                                                      | code comment |
| before record | Only maps that draw entities ask for the entity registry                                          | An editor's map, as in onboarding, never needs it.                                                                                                                                                                               | code comment |
| before record | Cluster bubbles show entity colours only while trails are shown                                   | Coloured borders then match avatars to trails.                                                                                                                                                                                   | code comment |
| 2026-11-15    | Fits of entity markers and editable locations without a radius cover the shortest arc             | Entities on both sides of the antimeridian were fitted over the Atlantic, with none in view ([#55895](https://github.com/home-assistant/frontend/issues/55895)). [#55927](https://github.com/home-assistant/frontend/pull/55927) | pcan08       |
| 2026-11-15    | Fits with zones or radii keep their own longitudes                                                | The widest gap between the corners of an area can fall inside it, which then drops out of the fit. [More](#zones-and-radii-keep-their-own-longitudes)                                                                            | pcan08       |
| 2026-11-15    | On Leaflet, entity markers, accuracy circles and zones are drawn on the copy of the world in view | Leaflet draws a layer at its own longitude only, so after a fit across the antimeridian some were missing. [#55927](https://github.com/home-assistant/frontend/pull/55927)                                                       | pcan08       |
| 2026-11-15    | Cluster bubbles are centred on the shortest arc of their members                                  | A bubble across the antimeridian showed on the other side of the world, and later moved with the order of its members. [#55927](https://github.com/home-assistant/frontend/pull/55927)                                           | pcan08       |
| 2026-11-18    | A location across the antimeridian from the view counts as in view when it shows                  | The map card flew to an entity already on screen, and the locations editor stopped following an edited location. [Review](https://github.com/home-assistant/frontend/pull/55927#discussion_r4596934717)                          | maartenla    |
| 2026-12-17    | Later fits move to the copy of the world in view; the first fit stays where the content is        | On Leaflet, a later fit panned the long way round the world. The first fit jumps, and paths stay where they were drawn. [Review](https://github.com/home-assistant/frontend/pull/55927#discussion_r4966203057)                   | pcan08       |

### Zones and radii keep their own longitudes

- **Considered:** fitting zones, radii and explicit bounding boxes across the antimeridian too, by working on longitude intervals instead of corner points.
- **Gave up:** it is not needed to fix [#55895](https://github.com/home-assistant/frontend/issues/55895), and corner points can't tell which side of a gap is inside an area. Such fits behave as before the fix. [Review](https://github.com/home-assistant/frontend/pull/55927#discussion_r4579005806)
- **Reopen when:** someone reports a map with zones on both sides of the antimeridian.
