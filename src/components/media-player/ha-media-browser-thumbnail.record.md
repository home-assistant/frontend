---
component: Media browser thumbnail
element: ha-media-browser-thumbnail
code:
  - src/components/media-player/ha-media-browser-thumbnail.ts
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

# Media browser thumbnail

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows a media item's thumbnail as a background image.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Brand: brand icons show smaller, in the version for the light or dark theme.
- `variant.2` Small: tiny images render pixelated instead of blurred.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Local thumbnails are fetched with authentication and inlined.
- `behaviour.2` Only a few local thumbnails load at once across the page. The others wait in a queue.
- `behaviour.3` Loading stops when the element leaves the page, and starts again when it comes back.
- `behaviour.4` A thumbnail that fails to load shows nothing.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The picture is a CSS background, so it has no text alternative.

**Integration** `[review]`

- `integration.1` Used by `ha-media-player-browse`, its list rows and `ha-media-item-picker`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders one background image.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                            | Reason                                                                                                                        | By           |
| ------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Only a few local thumbnails load at once            | Slow local thumbnails would take all of the browser's connections, and requests such as starting playback would wait for them | code comment |
| before record | Loading is aborted when the element leaves the page | Thumbnails that are no longer shown shouldn't keep loading                                                                    | code comment |
| before record | Local thumbnails are fetched and inlined            | They need authentication                                                                                                      | code comment |
| before record | SVGs and brand icons are never pixelated            | They scale natively, and pixelated rendering would break vector output                                                        | code comment |
