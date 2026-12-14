---
component: Icon button toggle
element: ha-icon-button-toggle
code:
  - src/components/ha-icon-button-toggle.ts
figma: "[open]"
related:
  - src/components/ha-icon-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Icon button toggle

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-icon-button`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Border only: when selected, draws a ring instead of a filled circle.
- `variant.2` Mismatch: `border-only` is only used in the styles. It isn't declared as a property.

**States** `[review]`

- `state.1` Selected: a filled circle sits behind the icon, and the icon switches to a contrasting colour. The parent's selected layer is turned off.
- `state.2` Selected and disabled: no circle.
- `state.3` The circle fades in and out.
- `state.4` Mismatch: `selected` is declared again, with the same options as in the parent.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Inside `ha-icon-button-group`, the group draws a sliding thumb instead of the circle.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaIconButton` and only adds styles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                            | Reason                                        | By           |
| ------------- | --------------------------------------------------- | --------------------------------------------- | ------------ |
| before record | `ha-icon-button-group` can hide the selected circle | So its sliding thumb draws the circle instead | code comment |
