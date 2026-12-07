---
component: Text selector
element: ha-selector-text
code:
  - src/components/ha-selector/ha-selector-text.ts
figma: "[open]"
related:
  - src/components/input/ha-input.record.md
  - src/components/ha-textarea.record.md
  - src/components/input/ha-input-multi.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Text selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-input`, `ha-textarea` or `ha-input-multi`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single line: `ha-input`, with optional prefix and suffix.
- `variant.2` Multiline: `ha-textarea` that grows with its content.
- `variant.3` Multiple: `ha-input-multi`, a list of values.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` A password type gets a show password toggle.
- `behaviour.2` With a pattern, the field validates while typing and shows the selector's message.
- `behaviour.3` An empty value becomes no value when the field isn't required.
- `behaviour.4` Focus and validity are passed to the field.
- `behaviour.5` Focus that reaches the selector from outside, such as a form focusing its first field, is passed on to the field.

**Content** `[review]`

- `content.1` The multiline field has no spell check and no auto capitalisation.
- `content.2` The placeholder comes from the input, else from the selector, in the single line field.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `text` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that picks one of the three text fields. Its shadow root delegates focus. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
