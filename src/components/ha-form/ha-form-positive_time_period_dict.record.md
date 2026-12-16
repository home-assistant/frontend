---
component: Form duration field
element: ha-form-positive_time_period_dict
code:
  - src/components/ha-form/ha-form-positive_time_period_dict.ts
figma: "[open]"
related:
  - src/components/ha-duration-input.record.md
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form duration field

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-duration-input`. The field `ha-form` renders for a `positive_time_period_dict` schema.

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

- `state.1` Required and disabled are passed to the duration input.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The helper text that `ha-form` passes isn't used.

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

A `LitElement` that renders `ha-duration-input` and delegates focus and validity to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
