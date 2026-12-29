---
component: Form float field
element: ha-form-float
code:
  - src/components/ha-form/ha-form-float.ts
figma: "[open]"
related:
  - src/components/input/ha-input.record.md
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form float field

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders an `ha-input` of type number. The field `ha-form` renders for a `float` schema.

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

- `state.1` Required: the input is required and validates on blur, with a localised required message.
- `state.2` Disabled is passed to the input.

**Behaviour** `[review]`

- `behaviour.1` A comma is read as a decimal point.
- `behaviour.2` No value is sent while the text ends in a point, or is only `-` or `-0`, so people can keep typing.
- `behaviour.3` Empty or unreadable text sends no value.
- `behaviour.4` Fires `value-changed` only when the number changes.
- `behaviour.5` The text stays as typed when it is the same number as the data, so zeros after the point are kept while typing, as in `ha-selector-number`.

**Content** `[review]`

- `content.1` An optional suffix from the schema shows at the end of the input.
- `content.2` The input uses a decimal keyboard and any step.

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

A `LitElement` that renders `ha-input` and delegates focus to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                     | Reason                                                                                                | By           |
| ------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------ |
| before record | No value is sent while the text ends in a zero after a point | So people can keep typing decimal places                                                              | code comment |
| before record | No value is sent for `-` or `-0`                             | So people can start typing a negative value                                                           | code comment |
| 2026-12-29    | A number that ends in a zero after a point is sent           | Changing 5.05 to 5.0 or pasting 2.50 kept the old value. `behaviour.2` rewritten, `behaviour.5` added | A3drew       |
