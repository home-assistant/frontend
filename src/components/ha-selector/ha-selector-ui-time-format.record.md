---
component: UI time format selector
element: ha-selector-ui_time_format
code:
  - src/components/ha-selector/ha-selector-ui-time-format.ts
figma: "[open]"
related:
  - src/components/ha-time-format-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# UI time format selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-time-format-picker`.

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

- `content.1` `[drift]` It has no required setting and doesn't use the selector options.
- `content.2` `[open]` The `date_only` option is passed to the picker as `date-only`.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `ui_time_format` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-time-format-picker` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
