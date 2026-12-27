---
component: Time selector
element: ha-selector-time
code:
  - src/components/ha-selector/ha-selector-time.ts
figma: "[open]"
related:
  - src/components/ha-time-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Time selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-time-input`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Not required by default.

**Behaviour** `[review]`

- `behaviour.1` The input is clearable and shows seconds unless the selector turns them off.
- `behaviour.2` Only a string value is passed on.
- `behaviour.3` Validity comes from the time input.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `time` selector type.
- `integration.2` Reads the locale from context.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-time-input` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
