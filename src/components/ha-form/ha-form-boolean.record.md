---
component: Form boolean field
element: ha-form-boolean
code:
  - src/components/ha-form/ha-form-boolean.ts
figma: "[open]"
related:
  - src/components/ha-checkbox.record.md
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form boolean field

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-checkbox`. The field `ha-form` renders for a `boolean` schema.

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

- `state.1` Disabled is passed to the checkbox.

**Behaviour** `[review]`

- `behaviour.1` Fires `value-changed` with the checked state on every change.

**Content** `[review]`

- `content.1` The label is the checkbox text and the helper is its hint.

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

A `LitElement` that renders `ha-checkbox` and centres it in a row. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
