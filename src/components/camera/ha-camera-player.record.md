---
component: Camera player
element: ha-camera-player
code:
  - src/components/camera/ha-camera-player.ts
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

# Camera player

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-camera-stream` and adds its own controls, zoom and pan on top.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **viewport**: holds the stream and takes the zoom and pan gestures.
2. **stream**: `ha-camera-stream`, moved and scaled while zoomed in.
3. **placeholder**: `ha-camera-placeholder` over the stream while the camera is unavailable.
4. **stream badge**: `ha-camera-stream-badge` in the top row, shows the connection.
5. **minimap**: the whole picture with the visible part marked, only while zoomed in.
6. **reset zoom button**: only while zoomed in.
7. **zoom hint**: short text that says to hold the modifier key while scrolling.
8. **sound button**: mutes and unmutes, only when the stream has audio.
9. **picture in picture and full screen buttons**: only when the browser supports them.
10. **play button**: in the middle, when the video was paused from outside.

### Statements

**Function** `[review]`

- `function.1` Plays a live camera stream with controls that look the same in every browser.
- `function.2` Selecting the stream badge opens the stream info dialog, which follows the stream status while open.

**Variants** `[review]`

- `variant.1` Fill: takes the height it is given and keeps the picture in the middle. Otherwise the player keeps the picture's aspect ratio.

**States** `[review]`

- `state.1` Connecting, live, unavailable and disconnected come from the stream. The badge stays visible while the stream isn't live.
- `state.2` Zoomed: the picture is scaled and can be panned. The minimap and the reset button show.
- `state.3` Muted: the sound button stays visible while the other controls hide.
- `state.4` Paused from outside: a play button shows in the middle.
- `state.5` Full screen and picture in picture change the icon and label of their buttons.

**Behaviour** `[review]`

- `behaviour.1` The controls hide after a short time without input. Moving the mouse or focusing a control shows them. They stay while the mouse is over a control or a control has keyboard focus.
- `behaviour.2` On touch screens a tap toggles the controls.
- `behaviour.3` Zoom: the modifier key (ctrl or cmd) with the scroll wheel, a pinch, or a double click or double tap. Another one resets it. Dragging pans while zoomed in.
- `behaviour.4` The scroll wheel alone keeps scrolling the page and shows the zoom hint.
- `behaviour.5` Until the stream knows its picture size, the player uses the size stored for this camera last time, then the poster's size, then a default ratio.
- `behaviour.6` When the browser blocks playing with sound, it plays muted. When playing is blocked completely, the play button shows.
- `behaviour.7` With keep awake set, it holds a screen wake lock and asks for it again whenever the page shows.
- `behaviour.8` In the companion app, the app plays the stream in its own player, so this player shows only the stream, without controls or zoom.
- `behaviour.9` Switching to another camera resets the zoom.
- `behaviour.10` Fires an event when the picture's aspect ratio changes.
- `behaviour.11` In full screen it keeps clear of notches and rounded corners.

**Content** `[review]`

- `content.1` Button labels and the zoom hint are localised. The hint names the platform's modifier key.

**Accessibility** `[review]`

- `accessibility.1` Every control is an `ha-icon-button` with a localised label that follows its state.
- `accessibility.2` The zoom hint and the minimap are hidden from assistive technology.
- `accessibility.3` Zoom and pan have no keyboard controls.

**Integration** `[review]`

- `integration.1` Used by the camera more info dialog.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` around `ha-camera-stream`. The zoom and pan maths live in `camera/zoom-pan.ts`. No theme-facing custom properties.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                     | Reason                                                                                                                                            | By           |
| ------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The wheel listener isn't passive                                             | So zooming can stop the page from scrolling                                                                                                       | code comment |
| before record | The modifier key is needed to zoom with the wheel                            | A touchpad pinch scrolls with ctrl held, and the wheel alone keeps scrolling the page                                                             | code comment |
| before record | The last input type is tracked on the document, in the capture phase         | Dialogs stop their key presses from bubbling, hover sticks after a tap on touch screens, and focus moved by a script can look like keyboard focus | code comment |
| before record | In the companion app only the stream shows                                   | The app plays it in its own player over the page, which this player's controls and zoom can't reach                                               | code comment |
| before record | The badge stays visible while the stream isn't live                          | So the user sees what happens                                                                                                                     | code comment |
| before record | The sound button stays visible while muted                                   | So it is clear there is sound                                                                                                                     | code comment |
| before record | The minimap shows the whole picture with the visible part                    | So it is clear the zoom is digital and where in the picture it is                                                                                 | code comment |
| before record | The minimap isn't mirrored in right-to-left languages                        | The picture isn't mirrored either                                                                                                                 | code comment |
| before record | The aspect ratio of each camera is stored                                    | So the player opens at its size next time                                                                                                         | code comment |
| before record | The wake lock is requested again when the page shows                         | Browsers release it when the page is hidden                                                                                                       | code comment |
| before record | Playback falls back to muted                                                 | Browsers can block playing with sound                                                                                                             | code comment |
| before record | A pause while entering full screen is resumed once in the companion apps     | The apps pause the video while entering full screen, and only once so a pause in the iPhone's own full screen controls stays                      | code comment |
| before record | On Safari for iPhone, full screen shows only the video with its own controls | That browser can only show a video full screen, not other elements                                                                                | code comment |
| before record | Picture in picture is read from the video's events                           | The document only reports the outermost shadow host                                                                                               | code comment |
| before record | Dragging the picture is prevented                                            | Dragging an image, like an MJPEG stream, would drag it out instead of panning                                                                     | code comment |
| before record | The pointer is captured on press                                             | So a mouse released outside the player still ends its press                                                                                       | code comment |
