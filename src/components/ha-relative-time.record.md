---
component: Relative time
element: ha-relative-time
code:
  - src/components/ha-relative-time.ts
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

# Relative time

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ReactiveElement`, not `LitElement`. Writes a relative time, like "5 minutes ago", as its own text.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Format: `long` (default), `short`, `narrow`.

**States** `[review]`

- `state.1` Without a date it shows a localised "never".

**Behaviour** `[review]`

- `behaviour.1` Updates itself while the difference is in seconds more often than once it is in minutes.
- `behaviour.2` Can capitalise the first letter.

**Content** `[review]`

- `content.1` Formatted in the user's locale.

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

A `ReactiveElement` without shadow root that sets its `textContent`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                             | Reason                                            | By           |
| ------------- | ------------------------------------ | ------------------------------------------------- | ------------ |
| before record | The time refreshes itself on a timer | So the relative time keeps counting up on its own | code comment |
