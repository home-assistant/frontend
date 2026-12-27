---
component: Browse media manual entry
element: ha-browse-media-manual
code:
  - src/components/media-player/ha-browse-media-manual.ts
figma: "[open]"
related:
  - src/components/media-player/ha-media-player-browse.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Browse media manual entry

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A card for typing a media content ID. Rendered by `ha-media-player-browse` for the manual entry source.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **form**: `ha-form` with a required content ID and an optional content type.
2. **submit button**: at the end of the card.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Hide content type: leaves out the content type field.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Submit fires a manual media picked event with the ID and type, as empty strings when missing.
- `behaviour.2` Mismatch: the content ID is required in the form, but submit is never disabled and can send an empty ID.

**Content** `[review]`

- `content.1` Labels and helpers are localised. The caller can replace the content ID helper.

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `ha-card` and `ha-form`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
