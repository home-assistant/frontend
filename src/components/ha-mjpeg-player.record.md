---
component: MJPEG player
element: ha-mjpeg-player
code:
  - src/components/ha-mjpeg-player.ts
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

# MJPEG player

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows an MJPEG stream as an image, with picture in picture through a hidden video.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **placeholder**: keeps room for the picture until the first frame.
2. **image**: the stream.
3. **video**: hidden, only plays for picture in picture.

### Statements

**Function** `[review]`

- `function.1` Picture in picture copies the image into a canvas that the hidden video plays.
- `function.2` Can restart the stream and wait for its first frame.

**Variants** `[review]`

- `variant.1` Fit mode: `cover`, `contain`, `fill`.

**States** `[review]`

- `state.1` Loading: until the first frame arrives. Fires `load` then.
- `state.2` Picture in picture is only offered when the image can be copied, so not for images from another origin.

**Behaviour** `[review]`

- `behaviour.1` Picture in picture stops copying when it closes or the player is removed.
- `behaviour.2` The image can't be dragged or selected.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The image uses the given alt text, or an empty one.
- `accessibility.2` The hidden video is `aria-hidden`.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with an `img` and a hidden `video`. Copies frames on an interval while picture in picture is open.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                              | Reason                                                                                       | By           |
| ------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------ |
| before record | Frames are copied at a limited rate                   | MJPEG streams rarely send more frames than that                                              | code comment |
| before record | The video only plays while picture in picture is open | So browsers don't offer picture in picture on their own                                      | code comment |
| before record | The source is removed on restart                      | Otherwise the image keeps its last frame, so the next frame might not be from the new stream | code comment |
| before record | Loading only waits for a first frame                  | An MJPEG stream never finishes loading                                                       | code comment |
| before record | Frames are copied through a bitmap                    | Firefox only draws the first frame of an MJPEG image, a bitmap has the current one           | code comment |
| before record | A placeholder keeps the room of a picture             | So nothing jumps when the first frame arrives                                                | code comment |
| before record | The loading image is shown over the placeholder       | Some browsers don't load a stream they don't show                                            | code comment |
| before record | The video stays rendered                              | So it can play for picture in picture                                                        | code comment |
