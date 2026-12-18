---
component: Picker field
element: ha-picker-field
code:
  - src/components/ha-picker-field.ts
figma: "[open]"
related:
  - src/components/ha-combo-box-item.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Picker field

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement` with `PickerMixin`. The closed field of a picker: a button that shows the value, used by `ha-generic-picker`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **trigger**: a native `button` with an `ha-combo-box-item` inside.
2. **start**: an image, an icon or the `start` slot.
3. **label**: shown as an overline when there is a value.
4. **headline**: the value, from the value renderer, or the placeholder.
5. **unknown text**: supporting text when the value is unknown.
6. **clear button**: an `ha-icon-button` to clear the value.
7. **arrow**: a menu-down icon at the end.
8. **bottom line**: a line under the field that shows focus and errors.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: the field is dimmed, the ripple is off and the trigger is disabled.
- `state.2` Invalid: the bottom line and the placeholder use the error colour.
- `state.3` Unknown: the field gets a warning fill and shows a localised unknown item text.
- `state.4` Focus: the bottom line gets thicker and uses the primary colour.
- `state.5` Required: an asterisk after the label or placeholder, and no clear button.
- `state.6` The bottom line animates when its thickness and colour change.

**Behaviour** `[review]`

- `behaviour.1` Fires `clear` when the clear button is clicked. Opening the picker is left to the caller.
- `behaviour.2` The clear button shows only with a value, when not required, not disabled and not hidden.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` When the label isn't shown, a hidden label is added and linked to the trigger with `aria-labelledby`.
- `accessibility.2` The trigger has no outline. The bottom line shows focus instead.
- `accessibility.3` The clear button label is localised.
- `accessibility.4` The trigger has no `aria-haspopup` or `aria-expanded`.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `PickerMixin`, which declares the shared picker properties.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                         | Reason                                                                                                                      | By             |
| ------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | The trigger has no focus outline | The bottom line shows focus instead                                                                                         | code comment   |
| 2026-12-08    | Invalid CSS fixed                | `transform` changed to `transition`. The underline uses the same transition token as `ha-input`, and follows reduced motion | matthiasdebaat |
