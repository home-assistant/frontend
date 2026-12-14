---
component: HLS player
element: ha-hls-player
code:
  - src/components/ha-hls-player.ts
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

# HLS player

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Plays an HLS camera stream in a video element.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **error**: an `ha-alert` when the stream fails.
2. **video**: the video element.

### Statements

**Function** `[review]`

- `function.1` Plays the stream of a camera entity, or a given stream URL.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Retryable error: the error shows above the video, and is removed when a new part of the stream loads.
- `state.2` Fatal error: the error replaces the video and scrolls when it doesn't fit.

**Behaviour** `[review]`

- `behaviour.1` For an entity, it fetches the stream URL first. This needs the stream integration.
- `behaviour.2` Uses hls.js when the browser supports it, and the browser's own HLS playback otherwise. hls.js is loaded on demand.
- `behaviour.3` In the Android app, an HEVC stream is handed to the app's player, which is kept in place over the video.
- `behaviour.4` Low-latency mode is only used when few streams play at once, or the connection uses HTTP/2.
- `behaviour.5` When the page is hidden, the stream stops after a delay. In the companion apps it stops at once, unless the video is entering full screen.
- `behaviour.6` When the page is shown again, the stream restarts. A video in picture-in-picture keeps playing.
- `behaviour.7` Network and media errors are retried. Other fatal errors stop playback.
- `behaviour.8` Reports whether the stream has audio and video.

**Content** `[review]`

- `content.1` Mismatch: most error messages are English text in the code, like "Streaming component is not loaded." and "Error playing stream". Only the unsupported video message is localised.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Sends messages to the Android companion app to play, resize and stop its own player.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders a video element and drives it with hls.js, the native player or the companion app's player.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                          | Reason                                                                                                                | By           |
| ------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The video element isn't cached                                    | It is removed on disconnect                                                                                           | code comment |
| before record | The app's player is told when the video resizes                   | It only follows the video when told, also when the video changes size without the window, like in a dialog that grows | code comment |
| before record | Each clean up increases a counter                                 | So a start that is still waiting on the network knows it is outdated                                                  | code comment |
| before record | In the companion apps, a hidden page stops the stream at once     | The apps pause timers in the background, so a delayed clean up wouldn't run until the app is opened again             | code comment |
| before record | Restarting an entity stream fetches a new URL                     | The stream URL stops working once the stream has been idle for a while                                                | code comment |
| before record | The player gets the regular playlist URL from the master playlist | So it doesn't have to load and parse the master playlist again                                                        | code comment |
| before record | Low-latency HLS is limited to few streams or HTTP/2               | It keeps several requests open, which can hit browser connection limits                                               | code comment |
| before record | The source is loaded once, before attaching the video             | Attaching runs again on every media error recovery and would restart the stream                                       | code comment |
| before record | Fatal errors scroll                                               | The player can be only as high as its picture                                                                         | code comment |
