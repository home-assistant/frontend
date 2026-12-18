---
component: Form select field
element: ha-form-select
code:
  - src/components/ha-form/ha-form-select.ts
figma: "[open]"
related:
  - src/components/ha-selector/ha-selector-select.record.md
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form select field

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-selector-select`. The field `ha-form` renders for a `select` schema.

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

- `state.1` Required: valid only with a value. `ha-form` checks this: `0` is a value; `undefined`, `null` and `""` are empty.
- `state.2` Disabled is passed to the select.

**Behaviour** `[review]`

- `behaviour.1` The schema options are turned into a select selector, with the field name as the translation key.
- `behaviour.2` A picked value is mapped back to the original option value, so numbers stay numbers.
- `behaviour.3` An empty value sends no value.

**Content**

`[open]`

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

A `LitElement` that passes the current value and option values to `ha-selector-select` as strings so the radio group can match numeric options. If values have the same string representation, the first option is used for both display and selection. It has no `reportValidity` of its own, so `ha-form` applies its required-value check. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                   | Reason                                                                                                                                                                    | By           |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | A picked value is mapped back to the original option value | The select returns strings, and the source type, like a number from a backend schema, has to be kept                                                                      | code comment |
| 2026-12-18    | Leave the required check to `ha-form`                      | Its empty-value rule already treats `0` as a value, so a copy here is not needed ([review](https://github.com/home-assistant/frontend/pull/57072#discussion_r4974514448)) | MindFreeze   |
