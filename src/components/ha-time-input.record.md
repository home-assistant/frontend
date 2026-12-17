---
component: Time input
element: ha-time-input
code:
  - src/components/ha-time-input.ts
figma: "[open]"
related:
  - src/components/ha-base-time-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Time input

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-base-time-input`. Turns a time string into fields and back.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Uses 12-hour or 24-hour fields, following the user's locale.

**Variants** `[review]`

- `variant.1` With seconds: adds a seconds field.
- `variant.2` Clearable: can be cleared, once it has a value.
- `variant.3` Placeholder labels: shows the field labels as placeholders.

**States** `[review]`

- `state.1` Disabled, required and auto-validate are passed to the base input.

**Behaviour** `[review]`

- `behaviour.1` A 24-hour time typed into a 12-hour input is turned into its 12-hour equivalent.
- `behaviour.2` Clearing the input clears the value.

**Content** `[review]`

- `content.1` Mismatch: the field labels are hard-coded English abbreviations, not translated.

**Accessibility** `[review]`

- `accessibility.1` An accessible name can be given for when there is no visible label.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-base-time-input`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                         | Reason                                    | By           |
| ------------- | ---------------------------------------------------------------- | ----------------------------------------- | ------------ |
| before record | The hours field is reset after a 24-hour time in a 12-hour input | So the field shows the 12-hour equivalent | code comment |
