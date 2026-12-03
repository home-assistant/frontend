---
component: Textarea
element: ha-textarea
code:
  - src/components/ha-textarea.ts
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

# Textarea

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps the Web Awesome textarea, from the Home Assistant fork `@home-assistant/webawesome`, with the shared input mixin.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: the floating label, from the property or the label slot.
2. **base**: the field surface with a bottom line.
3. **textarea**: the text area.
4. **hint**: helper text, or the validation message when invalid.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Resize: `none` (default), `vertical`, `horizontal`, `both`, `auto`. `auto` grows with the content up to a maximum height, then scrolls.

**States** `[review]`

- `state.1` Focus: the label and the bottom line take the primary colour. Focus styling can also be set from code.
- `state.2` Filled: the label is raised.
- `state.3` Invalid: the bottom line uses the danger colour and the hint shows the validation message.
- `state.4` Disabled: the disabled background and a not-allowed cursor.
- `state.5` Required: a marker after the label.
- `state.6` Hover: the hover background.
- `state.7` Mismatch: the `resize="auto"` styles use an attribute selector on the host, but `resize` is not reflected. Setting it as a property does not apply them.

**Behaviour** `[review]`

- `behaviour.1` Key presses don't bubble out of the component.
- `behaviour.2` With auto-validate, it validates on blur.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The hint is a polite live region, and becomes an alert while the field is invalid.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with `WaInputMixin` that renders `wa-textarea` and styles it through its parts.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                               | Reason                                                                                                       | By           |
| ------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------ |
| before record | The size adjuster is capped at the same maximum height | It shares a grid cell with the textarea, so without the cap it pushes the textarea down instead of scrolling | code comment |
