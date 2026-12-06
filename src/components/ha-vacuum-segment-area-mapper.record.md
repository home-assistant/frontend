---
component: Vacuum segment area mapper
element: ha-vacuum-segment-area-mapper
code:
  - src/components/ha-vacuum-segment-area-mapper.ts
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

# Vacuum segment area mapper

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that maps the cleaning segments of a vacuum to areas.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **group heading**: optional heading per segment group.
2. **segment row**: the segment name, an arrow and an `ha-area-picker`.
3. **orphaned areas**: a heading, a description and a row per area that refers to segments that no longer exist, each with a remove button.

### Statements

**Function** `[review]`

- `function.1` Loads the segments of the vacuum and lets each one be assigned to one area.
- `function.2` Lists areas mapped to segments that no longer exist, so they can be removed.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Loading: a loading text.
- `state.2` Error: an error alert.
- `state.3` No segments: an info alert.

**Behaviour** `[review]`

- `behaviour.1` Assigning a segment to an area takes it out of any other area.
- `behaviour.2` Areas left without segments are removed from the mapping.
- `behaviour.3` On small screens the arrow is hidden.

**Content** `[review]`

- `content.1` Mismatch: the error falls back to the English text "Failed to load segments" when the error has no message.

**Accessibility** `[review]`

- `accessibility.1` The remove buttons have a localised name with the area name.
- `accessibility.2` Every area picker has the same label, without the segment name.

**Integration** `[review]`

- `integration.1` Uses translation keys of the vacuum segment mapping dialog.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own layout, using `ha-area-picker`, `ha-alert` and `ha-icon-button`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
