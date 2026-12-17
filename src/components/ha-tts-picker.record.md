---
component: Text-to-speech picker
element: ha-tts-picker
code:
  - src/components/ha-tts-picker.ts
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

# Text-to-speech picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-select`. Picks a text-to-speech engine.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Lists the text-to-speech engines for the language and the configured country.
- `function.2` When required and empty, it shows the Home Assistant Cloud engine, or else the first engine that supports a language.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Engines that support no language are disabled.
- `state.2` Deprecated engines are left out, unless picked.
- `state.3` A "none" option is shown when the picker is not required, or when there is no value.
- `state.4` Nothing renders until the engines are loaded.

**Behaviour** `[review]`

- `behaviour.1` Loads the engines again, debounced, when the language changes.
- `behaviour.2` Clears the value when the picked engine is gone or supports no language.
- `behaviour.3` Reports the supported languages of the picked engine.

**Content** `[review]`

- `content.1` Engines that are entities use the entity name. Others use their own name.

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

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
