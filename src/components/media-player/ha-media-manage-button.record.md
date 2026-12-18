---
component: Media manage button
element: ha-media-manage-button
code:
  - src/components/media-player/ha-media-manage-button.ts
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

# Media manage button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A button that opens the media manage dialog.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Shown only for local media folders, and for image upload folders to administrators.

**Behaviour** `[review]`

- `behaviour.1` Closing the dialog fires a media refresh event.

**Content** `[review]`

- `content.1` The label is localised, with a folder edit icon.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used by the media browser panel and the media browser dialog.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders a small, filled `ha-button`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
