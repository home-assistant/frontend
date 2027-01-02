---
component: Assist chat
element: ha-assist-chat
code:
  - src/components/ha-assist-chat.ts
  - src/data/assist_voice_session.ts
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

# Assist chat

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` with a message list and a text input that runs an Assist pipeline.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **notice**: an `ha-alert` when the conversation agent can't control Home Assistant.
2. **messages**: a scrolling list of user and Home Assistant messages, in Markdown.
3. **details**: a toggle per message that shows the agent's thinking and tool calls.
4. **input**: an `ha-input` with a send button or a microphone button.
5. **listening indicator**: an animation while the microphone records.

### Statements

**Function** `[review]`

- `function.1` Sends text or speech to an Assist pipeline and shows the conversation.
- `function.2` Plays the spoken response when the pipeline has text to speech, or has no speech engines and its conversation agent handles audio input and output.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Processing: the send and microphone buttons are disabled.
- `state.2` With text in the input, or when the pipeline can't take speech, the send button shows. Otherwise the microphone button shows. A pipeline takes speech when it has speech to text, or has no speech engines and its conversation agent handles audio input and output.
- `state.3` Without microphone support, the microphone button shows a warning icon. Pressing it adds a message about the secure connection that is needed.
- `state.4` Error messages are styled as errors.

**Behaviour** `[review]`

- `behaviour.1` Enter sends the text.
- `behaviour.2` The input gets focus after the first render.
- `behaviour.3` It can start listening right away, and can send an initial prompt once.
- `behaviour.4` A new pipeline starts a new conversation with a greeting.
- `behaviour.5` The greeting is in the pipeline language when a translation for it exists, else in the interface language.
- `behaviour.6` After a spoken answer, it listens again when the agent continues the conversation. It waits for both the audio and the pipeline run to end, in either order.
- `behaviour.7` New messages scroll into view when the last one isn't fully visible.
- `behaviour.8` A spoken message that never gets a transcript is removed when the pipeline run ends.
- `behaviour.9` A new spoken or typed message, a new pipeline and closing the chat end the voice turn in progress: the microphone closes, the audio stops and its pipeline run is dropped. A message of that turn that is still empty is removed.
- `behaviour.10` It shows an error when the spoken response can't play. A run without a spoken response shows none.
- `behaviour.11` [open] A configured assistant greeting overrides the default localized greeting.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The details toggle is a button with `aria-expanded`.
- `accessibility.2` The send and microphone buttons have translated labels. The microphone label doesn't change while listening.
- `accessibility.3` The message list has no live region, so new replies aren't announced.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-alert`, `ha-markdown`, `ha-input` and `ha-icon-button`, and talks to the pipeline over the websocket connection. `AssistVoiceSession` runs the voice turns: it owns the microphone, the audio of the response and the pipeline run. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                           | Reason                                                                                                               | By           |
| ------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | A bare pipeline language counts as the interface's variant of it   | A lookup of the bare language, like `zh`, may not pick the interface's variant, like `zh-Hans`                       | code comment |
| before record | A failed greeting translation falls back to the interface language | So the chat still shows a greeting                                                                                   | code comment |
| before record | Only the newest greeting load sets the greeting                    | The pipeline can change while a translation loads                                                                    | code comment |
| before record | Toggling details changes the message in place                      | The streaming processor holds the same object. A new object would detach the message and freeze the chat             | code comment |
| before record | Recorded audio is buffered until speech to text starts             | The websocket only has a binary handler from that stage on                                                           | code comment |
| 2026-12-10    | A class of its own runs the voice turns, one turn at a time        | Events of the pipeline run, the audio and the user arrive in any order, and an older turn must not touch a newer one | #56738       |
