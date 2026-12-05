---
component: WebRTC player
element: ha-web-rtc-player
code:
  - src/components/ha-web-rtc-player.ts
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

# WebRTC player

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that plays a camera stream over WebRTC.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **video**: the stream.
2. **reconnecting overlay**: a spinner over the last frame while the stream starts again.
3. **error**: an error alert instead of the video.

### Statements

**Function** `[review]`

- `function.1` Sends an offer to the backend for the camera entity, then handles the stream in the browser.
- `function.2` Can send the microphone to the camera as two-way audio.

**Variants** `[review]`

- `variant.1` Native controls, muted, autoplay, inline playback, a poster, an aspect ratio and a fit mode can be set.

**States** `[review]`

- `state.1` Error: not supported, start failed, connect failed or no connection, each with a translated message.
- `state.2` Reconnecting: keeps the last frame with a spinner.
- `state.3` Microphone: off, connecting, on or denied.

**Behaviour** `[review]`

- `behaviour.1` A stream that lost its connection or got a backend error is retried once. A new stream that gets no answer or finds no path is not retried.
- `behaviour.2` The backend and the network path each get a time limit.
- `behaviour.3` When the page is hidden, the stream stops after a delay, at once in the companion apps, and not in picture-in-picture.
- `behaviour.4` When the page shows again, the stream starts again.
- `behaviour.5` A missing or busy microphone shows a toast and keeps the video running. A camera that rejects the microphone also keeps the video running.

**Content** `[review]`

- `content.1` Errors and microphone messages are localised.

**Accessibility** `[review]`

- `accessibility.1` The video has no accessible name of its own.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders a `<video>`, `ha-spinner` and `ha-alert`. It reads the API and connection from context. No theme-facing custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                         | Reason                                                                                                    | By           |
| ------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The backend gets a time limit to answer the offer                | It has to connect to the camera first                                                                     | code comment |
| before record | Finding a network path gets a time limit                         | Browsers can take minutes to give up on their own, or never do                                            | code comment |
| before record | Only lost connections and backend errors are retried, once       | A new connection that gets no answer or finds no path would most likely end the same way                  | code comment |
| before record | A retry waits a moment                                           | The backend needs time to tear down the failed session                                                    | code comment |
| before record | Turning on the microphone starts a new connection                | Not all providers support renegotiation, and Firefox rejects the new fingerprint that go2rtc answers with | code comment |
| before record | The microphone track is stopped, not disabled                    | So the browser releases the microphone                                                                    | code comment |
| before record | In the companion apps the stream stops at once when hidden       | The apps pause timers in the background, so a delayed clean-up would not run                              | code comment |
| before record | Audio is always added, even when muted                           | So it can be unmuted later                                                                                | code comment |
| before record | A data channel is set up                                         | Some cameras need one to start a stream                                                                   | code comment |
| before record | The player tells the stream it has no video after a failed start | So the camera stream can fall back                                                                        | code comment |
| before record | The last frame is kept while starting again                      | Instead of showing the poster                                                                             | code comment |
