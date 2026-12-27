---
component: Form divider
element: ha-form-divider
code:
  - src/components/ha-form/ha-form-divider.ts
figma: "[open]"
related:
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form divider

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The field `ha-form` renders for a `divider` schema.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Draws a horizontal line between fields.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Renders a native `<hr>`, so it is exposed as a separator.

**Integration** `[review]`

- `integration.1` `ha-form-optional_actions` puts one above each added action and above its add button.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders an `<hr>`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
