---
component: Camera stream badge
element: ha-camera-stream-badge
code:
  - src/components/camera/ha-camera-stream-badge.ts
figma: "[open]"
related:
  - src/components/camera/ha-camera-player.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Camera stream badge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Only rendered by `ha-camera-player`, over the stream.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **button**: the pill that holds the dot and the label.
2. **dot**: shows the connection state by colour.
3. **label**: the localised name of the state.

### Statements

**Function** `[review]`

- `function.1` Shows over a camera stream whether it is live. It has no click handling of its own: `ha-camera-player` opens the stream info dialog when it is selected.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Live, connecting, unavailable and disconnected, read from the status. Disconnected wins over unavailable, and unavailable over connecting.
- `state.2` Connecting: the dot pulses, unless reduced motion is requested.
- `state.3` Without a status it renders nothing.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The label is localised. Protocol names are not translated.

**Accessibility** `[review]`

- `accessibility.1` It is a native button, described by a hidden localised text that says it shows details.
- `accessibility.2` The focus ring is white, so it shows on the dark backing.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with a native `<button>`. No theme-facing custom properties.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                              | Reason                                                 | By             |
| ------------- | ----------------------------------------------------- | ------------------------------------------------------ | -------------- |
| before record | The badge has a dark, blurred backing with white text | So it stays readable on a dark and on a bright picture | code comment   |
| before record | Protocol names are not localised                      | They are the same in every language                    | code comment   |
| 2026-12-05    | JSDoc corrected to match the code                     | Mismatch fixed in the JSDoc: `function.1` rewritten    | matthiasdebaat |
