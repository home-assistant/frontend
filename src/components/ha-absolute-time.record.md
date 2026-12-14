---
component: Absolute time
element: ha-absolute-time
code:
  - src/components/ha-absolute-time.ts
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

# Absolute time

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `ReactiveElement` without a shadow root that writes a formatted date and time as its own text.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows a date and time as an absolute value, formatted with the user's locale and the Home Assistant configuration.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Without a date and time it shows the translated "never" text.
- `state.2` Shows nothing until the locale and configuration are available.

**Behaviour** `[review]`

- `behaviour.1` Formats the text again just after midnight, so relative day words stay correct.
- `behaviour.2` Mismatch: the midnight refresh is only scheduled when a date and time is already set when the element connects. If it is set later, the text isn't refreshed at midnight.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Renders into the light DOM, so the text takes the styles of the surrounding element.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `ReactiveElement` with no template and no styles. It reads the locale and configuration from context and sets its own text.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
