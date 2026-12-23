---
component: Humidifier state
element: ha-humidifier-state
code:
  - src/components/ha-humidifier-state.ts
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

# Humidifier state

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows the state, target and current humidity of a humidifier entity.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **target line**: the state, the mode and the target humidity.
2. **current line**: the current humidity, when known.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Unavailable or unknown: only the localised state shows.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` When the humidifier isn't off and reports an action, the action shows first with the state in brackets.
- `content.2` State, mode and humidity values use the entity formatters. The current line has a localised prefix.
- `content.3` Values are always laid out left to right.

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

A `LitElement` with its own layout. Reads the formatters from context.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
