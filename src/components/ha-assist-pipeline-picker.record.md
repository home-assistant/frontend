---
component: Assist pipeline picker
element: ha-assist-pipeline-picker
code:
  - src/components/ha-assist-pipeline-picker.ts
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

# Assist pipeline picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders `ha-select` with the Assist pipelines.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Picks an Assist pipeline, the preferred pipeline, or optionally the last used one.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Shows nothing until the pipelines are loaded.

**Behaviour** `[review]`

- `behaviour.1` Picking the default option clears the value.
- `behaviour.2` The default is "last used" when that option is on, else "preferred".

**Content** `[review]`

- `content.1` The preferred option names the preferred pipeline.
- `content.2` Each pipeline shows its name and its language.
- `content.3` `[open]` A pipeline of a conversation entity that handles audio itself shows only its name.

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
