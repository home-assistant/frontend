---
component: Form integer field
element: ha-form-integer
code:
  - src/components/ha-form/ha-form-integer.ts
figma: "[open]"
related:
  - src/components/input/ha-input.record.md
  - src/components/ha-slider.record.md
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Form integer field

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders a slider or a number input. The field `ha-form` renders for an `integer` schema.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: plain text above the slider, in slider mode.
2. **checkbox**: turns an optional value on or off, in slider mode.
3. **slider**: an `ha-slider` with a value label, in slider mode.
4. **helper**: optional `ha-input-helper-text` below the slider.
5. **input**: an `ha-input` of type number, in input mode.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Slider: when the schema has a minimum and a maximum less than 256 apart.
- `variant.2` Input: in every other case.

**States** `[review]`

- `state.1` Optional, in slider mode: a checkbox comes first, and the slider is disabled while it is off.
- `state.2` Required, in input mode: the input validates on blur, with a localised required message.
- `state.3` Disabled is passed to the slider, checkbox and input.

**Behaviour** `[review]`

- `behaviour.1` Turning the checkbox on uses the last value, then the suggested value, then the default, then 0.
- `behaviour.2` Turning the checkbox off sends no value and remembers the last one.
- `behaviour.3` A required slider without data shows the suggested value, then the default, then the minimum.
- `behaviour.4` Text that ends in something that isn't a number is cut back to the number in the field.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The checkbox is named by the label.
- `accessibility.2` Mismatch: in slider mode the label is plain text next to the slider, so the slider has no accessible name from it.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-slider` with `ha-checkbox`, or `ha-input`, and delegates focus. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                               | Reason                                                                     | By           |
| ------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------ |
| before record | The last value is remembered when the checkbox is turned off           | So people can turn a field off and on again without losing their value     | code comment |
| before record | Trailing text is removed from the field when the number doesn't change | `parseInt` drops invalid text at the end, so the field is updated to match | code comment |
