---
component: Media upload button
element: ha-media-upload-button
code:
  - src/components/media-player/ha-media-upload-button.ts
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

# Media upload button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A button that uploads files to a local media folder.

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

- `state.1` Shown only for local media folders.
- `state.2` Uploading: the button is disabled, shows its spinner and counts down the files left.

**Behaviour** `[review]`

- `behaviour.1` Opens the file chooser for audio, video and images. More than one file can be chosen.
- `behaviour.2` Uploads the files one by one. On a failure it shows an alert and stops.
- `behaviour.3` Fires events when uploading starts and when it is done.
- `behaviour.4` Mismatch: the hidden file input is only removed after a choice. Cancelling the file chooser leaves it in the page.

**Content** `[review]`

- `content.1` Texts are localised.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used by the media manage dialog.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders an `ha-button`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                 | Reason                                                   | By           |
| ------------- | -------------------------------------------------------- | -------------------------------------------------------- | ------------ |
| before record | The file input is added to the page before it is clicked | Its change event doesn't fire in Safari on iOS otherwise | code comment |
