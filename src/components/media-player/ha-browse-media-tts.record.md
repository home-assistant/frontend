---
component: Browse media text to speech
element: ha-browse-media-tts
code:
  - src/components/media-player/ha-browse-media-tts.ts
figma: "[open]"
related:
  - src/components/media-player/ha-media-player-browse.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Browse media text to speech

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A card for writing a text to speech message. Rendered by `ha-media-player-browse` for text to speech sources.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **message**: an `ha-textarea`.
2. **language and voice pickers**: only when the engine lists languages.
3. **action button**: plays or picks the message.
4. **voice footer**: the selected voice ID with a copy button.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The message, language and voice are read from the item's content ID.
- `behaviour.2` Without a language it picks the one that matches the configured language and country, then the language alone. For the cloud engine it uses the cloud's default voice language when logged in.
- `behaviour.3` The last message is kept in local storage.
- `behaviour.4` The action fires a picked event with the message, language and voice in the content ID.
- `behaviour.5` Copying the voice ID shows a toast.

**Content** `[review]`

- `content.1` The message starts as a localised example that names the current user.
- `content.2` When the user has no name, the example uses the name Alice, on purpose.
- `content.3` The button text follows the action, play or pick.

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `ha-card`, `ha-textarea`, `ha-language-picker` and `ha-tts-voice-picker`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                   | Reason                                                                                                                                    | By           |
| ------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The typed message is saved to storage only before a render | A render can reset the message to the stored one, but writing every keystroke to storage is avoided                                       | code comment |
| 2026-12-16    | The example name Alice is kept, on purpose                 | Every user in Home Assistant has a name, so you almost never see it. A translation string without a name isn't worth it. Agreed on Slack. | bramkragten  |
