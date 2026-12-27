---
component: Water heater state
element: ha-water_heater-state
code:
  - src/components/ha-water_heater-state.ts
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

# Water heater state

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that shows a water heater's state and target temperature.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **state**: the formatted state, in bold.
2. **target**: the target temperature, or the low to high range.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The temperature uses the configured unit and the user's number format.
- `content.2` Both labels are laid out left to right, also in RTL.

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

A `LitElement` with its own layout. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                          | Reason                                      | By           |
| ------------- | ------------------------------------------------- | ------------------------------------------- | ------------ |
| before record | The target attributes are compared with `!= null` | So both null and undefined count as missing | code comment |
