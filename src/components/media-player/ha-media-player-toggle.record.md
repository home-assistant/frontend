---
component: Media player toggle
element: ha-media-player-toggle
code:
  - src/components/media-player/ha-media-player-toggle.ts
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

# Media player toggle

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A row with a media player's icon, name and a switch.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: a speaker that shows playing or paused.
2. **text**: the name and its context.
3. **switch**: `ha-switch`.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Checked and disabled are passed to the switch.
- `state.2` Without the entity's state it renders nothing.

**Behaviour** `[review]`

- `behaviour.1` Changing the switch updates checked and fires a change event.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The switch is named after the entity.

**Integration** `[review]`

- `integration.1` Used by the join media players dialog.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `ha-switch`.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision           | Reason                                 | By             |
| ---------- | ------------------ | -------------------------------------- | -------------- |
| 2026-12-15 | Dead style removed | The `take-height` rule matched nothing | matthiasdebaat |
