---
component: Media player toggle
element: ha-media-player-toggle
code:
  - src/components/media-player/ha-media-player-toggle.ts
figma: "[open]"
related:
  - src/components/media-player/ha-media-player-volume.record.md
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

Built on `LitElement`. A row with a media player's icon, name and a switch, and optionally its volume controls.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: a speaker that shows playing or paused.
2. **text**: the name and its context.
3. **switch**: `ha-switch`.
4. **leader badge**: marks the group leader, after the name.
5. **volume**: `ha-media-player-volume`, below the name.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Checked and disabled are passed to the switch.
- `state.2` Without the entity's state it renders nothing.
- `state.3` With `leader`, a leader badge follows the name.
- `state.4` With `show-volume`, the player's volume controls show below the name.

**Behaviour** `[review]`

- `behaviour.1` Changing the switch updates checked and fires a change event.
- `behaviour.2` Setting checked back during the change event also resets the switch.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The switch is named after the entity.
- `accessibility.2` The volume controls are named after the entity.

**Integration** `[review]`

- `integration.1` Used by the join media players dialog.
- `integration.2` The volume ignores the wheel, so the dialog's list scrolls.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `ha-switch` and `ha-media-player-volume`.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision           | Reason                                 | By             |
| ---------- | ------------------ | -------------------------------------- | -------------- |
| 2026-12-15 | Dead style removed | The `take-height` rule matched nothing | matthiasdebaat |
