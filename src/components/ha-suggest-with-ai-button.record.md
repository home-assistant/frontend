---
component: Suggest with AI button
element: ha-suggest-with-ai-button
code:
  - src/components/ha-suggest-with-ai-button.ts
figma: "[open]"
related:
  - src/components/chips/ha-assist-chip.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Suggest with AI button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-assist-chip`. Asks the AI task integration for a suggestion.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Only shows when the `ai_task` integration is loaded and has a default entity for generating data.
- `function.2` On click it runs the task the host gives it and passes the result on.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Idle: the default label.
- `state.2` Suggesting: the chip is active and pulses, and the label cycles through three texts.
- `state.3` Done: a primary glow and a done label.
- `state.4` Error: an error glow and an error label.
- `state.5` Done and error go back to idle after a short time.

**Behaviour** `[review]`

- `behaviour.1` Clicks while suggesting are ignored.
- `behaviour.2` The chip keeps its width while the label changes.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The state is only shown through the label text and the glow. There is no live region.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-assist-chip` with an icon. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
