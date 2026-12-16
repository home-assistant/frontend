---
component: Form string field
element: ha-form-string
code:
  - src/components/ha-form/ha-form-string.ts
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

# Form string field

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders an `ha-input`. The field `ha-form` renders for a `string` schema.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Password: when the field name contains `password`, `secret` or `token`, with a toggle to show the value.
- `variant.2` Email or URL: from the schema format. `fqdnurl` is a URL. Otherwise text.

**States** `[review]`

- `state.1` Required: the input validates on blur, with a localised required message.
- `state.2` Disabled is passed to the input.

**Behaviour** `[review]`

- `behaviour.1` An empty optional field sends no value.
- `behaviour.2` Autofocus and autocomplete come from the schema.

**Content** `[review]`

- `content.1` An optional suffix from the schema shows at the end of the input.

**Accessibility** `[review]`

- `accessibility.1` The field name is used as the native input id.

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

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
