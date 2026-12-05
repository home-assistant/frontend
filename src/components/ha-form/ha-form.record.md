---
component: Form
element: ha-form
code:
  - src/components/ha-form/ha-form.ts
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

# Form

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders a list of fields from a schema.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **root**: the column of fields.
2. **form error**: optional `ha-alert` at the top for the base error.
3. **field alert**: optional error or warning `ha-alert` above a field.
4. **field**: an `ha-selector` for a selector schema, or an `ha-form-<type>` element.

### Statements

**Function** `[review]`

- `function.1` Builds a form from a schema and keeps the data of all fields in one object.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: passed to every field. A field can also be disabled on its own.
- `state.2` A field shows an error alert, or a warning alert when it has no error.

**Behaviour** `[review]`

- `behaviour.1` Field elements are loaded on demand by schema type.
- `behaviour.2` Fields hidden by schema conditions are left out.
- `behaviour.3` A change in any field is merged into the data, and the form fires `value-changed` with the whole data.
- `behaviour.4` Validity checks every visible field and focuses the first invalid one.
- `behaviour.5` A required field without its own validity check is valid when it has a value. Boolean and constant fields are always valid.
- `behaviour.6` An optional selector field shows its default as a placeholder.

**Content** `[review]`

- `content.1` Without a label function, a field's label is its name.
- `content.2` A list of errors shows as a bulleted list.

**Accessibility** `[review]`

- `accessibility.1` Focus is delegated into the form.

**Integration** `[review]`

- `integration.1` Field context merges the form context, the selector's context and the field's own context, where the field wins.
- `integration.2` Subclasses can change the field element names and add properties for every field.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-selector` or `ha-form-<type>` elements and `ha-alert`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                 | Reason                             | By           |
| ------------- | ------------------------------------------------------------------------ | ---------------------------------- | ------------ |
| before record | The `value-changed` listener is attached when the shadow root is created | So no event from a field is missed | code comment |
