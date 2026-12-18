---
component: Media player picker
element: ha-media-player-picker
code:
  - src/components/media-player/ha-media-player-picker.ts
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

# Media player picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with this web browser and the media players that can browse media.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: the caller's control in the field slot, which opens the picker.
2. **rows**: an icon or state badge, the name and its context, and the entity ID when the user turned that on.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Unavailable players are disabled.
- `state.2` Hidden entities are left out.

**Behaviour** `[review]`

- `behaviour.1` The web browser comes first.
- `behaviour.2` An exact entity ID match moves to the top of the results.
- `behaviour.3` There is no clear button, and an empty value isn't passed on.
- `behaviour.4` The local output is represented by one "This device" option;
  Companion uses its native output when that preference is enabled.
- `behaviour.5` Companion callers hide remote Home Assistant players so the
  phone is not offered back to itself as a remote target. Desktop callers keep
  remote players available.

**Content** `[review]`

- `content.1` Names are localised. The no match text includes the search term.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used by the media bar in `src/panels/media-browser/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` around `ha-generic-picker`, with optional local-only filtering
for Companion callers.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
