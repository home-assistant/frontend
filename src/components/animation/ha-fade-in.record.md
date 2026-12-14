---
component: Fade in
element: ha-fade-in
code:
  - src/components/animation/ha-fade-in.ts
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

# Fade in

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

- `function.1` Fades its content in.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Plays on its own as soon as it is rendered, because it starts with play on.
- `behaviour.2` Runs once, and keeps the end state when it finishes.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used by `ha-skeleton-log` to fade its lines in.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `WaAnimation` and only sets defaults in the constructor: the `fadeIn` animation, one iteration and fill on both ends.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
