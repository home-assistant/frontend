---
component: Radio group
element: ha-radio-group
code:
  - src/components/radio/ha-radio-group.ts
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

# Radio group

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome radio group, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: the group's label.
2. **radios**: the `ha-radio-option` items.
3. **hint**: optional text below the group.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Required: a marker after the label. It follows the input's marker unless the group sets its own.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The JSDoc says a label is required for accessibility.

**Integration** `[review]`

- `integration.1` Manages `ha-radio-option` children instead of `wa-radio`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome `RadioGroup`, sets its radio tag to `ha-radio-option` and themes the required marker.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
