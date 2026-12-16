---
component: Climate state
element: ha-climate-state
code:
  - src/components/ha-climate-state.ts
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

# Climate state

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that shows the state and targets of a climate entity as text.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **state**: the HVAC action and mode, with the preset when set, in bold.
2. **target**: the target temperature or humidity, or a range.
3. **current**: the current temperature and humidity, in secondary text.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Unavailable or unknown: only the translated state shows.
- `state.2` Off: the HVAC action isn't shown.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Values are formatted for the user's locale.
- `content.2` Ranges are joined with a fixed `-`, and current temperature and humidity with a fixed `/`.
- `content.3` Values are laid out left to right. The text doesn't wrap.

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

A `LitElement` that uses the formatters from context. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
