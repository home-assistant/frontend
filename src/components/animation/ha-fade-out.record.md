---
component: Fade out
element: ha-fade-out
code:
  - src/components/animation/ha-fade-out.ts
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

# Fade out

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome animation (`WaAnimation`), from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Fades its content out.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Plays on its own as soon as it is rendered, because it starts with play on.
- `behaviour.2` Runs once, and keeps the end state when it finishes, so the content stays hidden.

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

Extends `WaAnimation` and only sets defaults in the constructor: the `fadeOut` animation, one iteration and fill on both ends.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
