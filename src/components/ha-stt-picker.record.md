---
component: Speech-to-text picker
element: ha-stt-picker
code:
  - src/components/ha-stt-picker.ts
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

# Speech-to-text picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-select`. Picks a speech-to-text engine.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Lists the speech-to-text engines for the language and the configured country.
- `function.2` When required and empty, it shows the Home Assistant Cloud engine, or else the first engine that supports a language.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Engines that support no language are disabled.
- `state.2` A "none" option is shown when the picker is not required, or when there is no value.
- `state.3` Nothing renders until the engines are loaded.

**Behaviour** `[review]`

- `behaviour.1` Loads the engines again, debounced, when the language changes.
- `behaviour.2` Clears the value when the picked engine is gone or supports no language.
- `behaviour.3` Reports the supported languages of the picked engine.

**Content** `[review]`

- `content.1` Engines that are entities use the entity name. Others use their own name.
- `content.2` The "none" label falls back to the English word "None" when there is no translation. This is on purpose, see the decision log.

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

| Date       | Decision                                                   | Reason                                                                                                                                                                                                                          | By          |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten |
