---
component: Camera stream
element: ha-camera-stream
code:
  - src/components/ha-camera-stream.ts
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

# Camera stream

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that picks and renders the stream players for a camera entity.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **player**: an `ha-web-rtc-player`, an `ha-hls-player`, an `ha-mjpeg-player` or an image.
2. **placeholder**: an `ha-camera-placeholder` when the MJPEG image fails.

### Statements

**Function** `[review]`

- `function.1` Shows a camera as WebRTC, HLS or MJPEG, depending on what the camera supports.
- `function.2` Can open the shown stream picture in picture and send the microphone to the camera on WebRTC.

**Variants** `[review]`

- `variant.1` Fit: `cover`, `contain` or `fill`.
- `variant.2` MJPEG video: shows MJPEG in a player that can open picture in picture.

**States** `[review]`

- `state.1` Unavailable: no players.
- `state.2` More than one player can be rendered while only one is visible.
- `state.3` When only WebRTC is supported and it fails, its player stays to show why.

**Behaviour** `[review]`

- `behaviour.1` Fetches capabilities again when the entity changes, Home Assistant starts or the camera becomes available.
- `behaviour.2` A new access token retries a failed MJPEG image.
- `behaviour.3` Reattaching resets the stream results.
- `behaviour.4` Fires events for capabilities, the visible stream type, the stream status and the poster size.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the MJPEG `alt` text is the English "Preview of the … camera.", not translated.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders the stream players and tracks their status. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                 | Reason                                                                       | By           |
| ------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------ |
| before record | Capabilities are cleared while the camera is unavailable                 | Core often doesn't know the camera then, as its integration didn't load      | code comment |
| before record | A new access token resets a failed MJPEG image                           | A new token gives a new MJPEG address, worth another try                     | code comment |
| before record | The MJPEG address is resolved against the Home Assistant URL             | Like the other streams, as the frontend can be served from elsewhere         | code comment |
| before record | A playing WebRTC stream isn't marked disconnected when Home Assistant is | It can come straight from the camera or an external go2rtc and keeps playing | code comment |
| before record | The status while disconnected keeps the player                           | So the player still shows its placeholder instead of nothing                 | code comment |
| before record | When WebRTC is the only stream and fails, the player is kept             | It shows why it failed. Only a browser without WebRTC falls back to MJPEG    | code comment |
| before record | The poster is loaded first to measure it, then reused                    | So the camera isn't asked for the image twice                                | code comment |
| before record | Stream results are reset when reattached                                 | The players start again when reattached                                      | code comment |
