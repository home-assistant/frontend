---
component: Text-to-speech voice picker
element: ha-tts-voice-picker
code:
  - src/components/ha-tts-voice-picker.ts
figma: "[open]"
related:
  - src/components/ha-select.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Text-to-speech voice picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-select`. Picks a voice of a text-to-speech engine.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Lists the voices of an engine for a language.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Nothing renders until an engine and a language are set and the voices are loaded.
- `state.2` A "none" option is shown when the picker is not required, or when there is no value.

**Behaviour** `[review]`

- `behaviour.1` Loads the voices again, debounced, when the engine or language changes.
- `behaviour.2` When the value is missing or no longer valid, it picks the first voice if required, or clears the value.

**Content**

`[open]`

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

A `LitElement` that renders `ha-select`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                   | Reason                                                                 | By           |
| ------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------ |
| before record | A required picker with no valid value picks the first voice and reports it | The select already shows that voice, so the parent gets the same value | code comment |
