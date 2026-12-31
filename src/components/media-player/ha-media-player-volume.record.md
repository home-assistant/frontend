---
component: Media player volume
element: ha-media-player-volume
code:
  - src/components/media-player/ha-media-player-volume.ts
figma: "[open]"
related:
  - src/components/ha-slider.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Media player volume

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The volume controls of one media player: mute, a volume slider, or volume down and up buttons.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **mute**: an icon button that toggles mute, when the player supports it.
2. **step buttons**: volume down and up, when the player can step but shows no slider.
3. **icon**: a speaker icon in front of the slider when there is no mute button.
4. **slider**: `ha-slider`, when the player supports setting the volume and reports it.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Renders nothing when the player is off, unless its state is assumed.
- `state.2` Renders nothing when the player has no volume controls.
- `state.3` Shows no slider while the volume level is unknown.

**Behaviour** `[review]`

- `behaviour.1` Dragging sends debounced updates, and the final value is sent once on release.
- `behaviour.2` A cancelled touch restores the volume instead of setting it.
- `behaviour.3` With `no-wheel`, the wheel scrolls the parent instead of changing the volume.
- `behaviour.4` Fires slider interaction start and stop events around a drag.

**Content** `[review]`

- `content.1` Button labels are localised.

**Accessibility** `[review]`

- `accessibility.1` With a label, the controls are a group named after it and the slider takes the same name.

**Integration** `[review]`

- `integration.1` Used by the media player more info dialog and by `ha-media-player-toggle` in the join media players dialog.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `ha-icon-button`, `ha-slider` and `VolumeSliderController`. The host is `display: contents`, so it leaves no gap in a parent when it renders nothing. The `volume` part is the row of controls.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
