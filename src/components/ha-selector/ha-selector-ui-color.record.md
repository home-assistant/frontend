---
component: UI colour selector
element: ha-selector-ui_color
code:
  - src/components/ha-selector/ha-selector-ui-color.ts
figma: "[open]"
related:
  - src/components/ha-color-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# UI colour selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-color-picker`.

### Out of scope

`[open]`

### Anatomy

`[open]`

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

- `content.1` The selector can add a none option, a state option, extra options and a default colour.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `ui_color` selector type.
- `integration.2` The older `ui-color` key maps to this selector.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-color-picker` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
