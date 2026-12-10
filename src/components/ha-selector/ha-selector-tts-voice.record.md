---
component: Text-to-speech voice selector
element: ha-selector-tts_voice
code:
  - src/components/ha-selector/ha-selector-tts-voice.ts
figma: "[open]"
related:
  - src/components/ha-tts-voice-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Text-to-speech voice selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-tts-voice-picker`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The language and engine come from the selector, else from the context.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `tts_voice` selector type.
- `integration.2` The voice picker is inline, so the width rule doesn't apply to it. It fills the width through the select inside it.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-tts-voice-picker` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision          | Reason                                           | By             |
| ---------- | ----------------- | ------------------------------------------------ | -------------- |
| 2026-12-08 | Invalid CSS fixed | The width rule now targets `ha-tts-voice-picker` | matthiasdebaat |
