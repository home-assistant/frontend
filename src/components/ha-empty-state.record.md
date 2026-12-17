---
component: Empty state
element: ha-empty-state
code:
  - src/components/ha-empty-state.ts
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

# Empty state

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: optional icon above the heading.
2. **heading**: optional heading.
3. **description**: optional text below the heading.
4. **actions**: the default slot, for buttons.

### Statements

**Function** `[review]`

- `function.1` Fills an empty surface with a centred message.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Text is centred.

**Accessibility** `[review]`

- `accessibility.1` The heading is always an `h2`.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with a centred flex column.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
