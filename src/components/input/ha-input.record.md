---
component: Input
element: ha-input
code:
  - src/components/input/ha-input.ts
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

# Input

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome input (`wa-input`), from the Home Assistant fork `@home-assistant/webawesome`. It renders `wa-input` inside, with shared form logic from `WaInputMixin`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **base**: the field surface.
2. **label**: floats inside the field and moves up when there is a value or focus.
3. **start**: optional content before the value, like an icon or a prefix.
4. **input**: the native input.
5. **end**: optional content after the value, like a suffix.
6. **clear button**: optional icon button that clears the value.
7. **password toggle**: optional icon button that shows or hides a password.
8. **hint**: helper text below the field, replaced by the validation message when invalid.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Appearance: `material` (default), `outlined`.
- `variant.2` Material has a filled surface with a line at the bottom. Outlined has a border.
- `variant.3` Outlined without a label is compact.
- `variant.4` Inset label: the label stays inside, above the value. It is on when there is a prefix and a label.
- `variant.5` Type: text (default), number, password, email, search, tel, url, date, datetime-local, time, color.

**States** `[review]`

- `state.1` Focused: the label and the bottom line or border take the primary colour, and the bottom line thickens.
- `state.2` Hover: the surface and the outlined border change.
- `state.3` Disabled: the surface uses the disabled background and the label is dimmed.
- `state.4` Invalid: the label, bottom line and hint use the danger colours, and the hint shows the validation message.
- `state.5` Required: a marker is added after the label. The theme can change it.
- `state.6` Read-only is passed to the inner input.
- `state.7` The label is raised when there is a value, a placeholder with a label, an inset start, or for date and color types.
- `state.8` The hint area collapses when there is no hint, it isn't required and it isn't invalid.

**Behaviour** `[review]`

- `behaviour.1` With auto-validate, the field is checked on blur.
- `behaviour.2` Once invalid, it is checked again on every input and value change.
- `behaviour.3` Values written by a password manager without input events are picked up on focus and before validity checks.
- `behaviour.4` The label is moved past the start content and follows its width when it changes.

**Content** `[review]`

- `content.1` The clear and password buttons have localised names.
- `content.2` Mismatch: the clear and password button names fall back to English when no translations are available.

**Accessibility** `[review]`

- `accessibility.1` `aria-invalid` is set on the native input on every update.
- `accessibility.2` The hint is a polite live region, and becomes an alert when invalid.
- `accessibility.3` An accessible label can name the input when it has no visible label.
- `accessibility.4` Key presses on the password toggle don't bubble out of it.

**Integration** `[review]`

- `integration.1` Mismatch: the JSDoc names the slots `clear-icon`, `show-password-icon` and `hide-password-icon`. The code has `clear-button` and `password-toggle-button`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with `WaInputMixin` that renders `wa-input` and maps its parts to Home Assistant tokens. Subclasses can add default start and end content.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                          | Reason                                                                                                                                                | By           |
| ------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | `aria-invalid` is set on the native input by this component       | `wa-input` never sets it, and WebKit then falls back to native validity, so an empty required field is announced as invalid before anything was typed | code comment |
| before record | The start slot width is watched with a resize observer            | Safari can report its width as 0 on first render, which leaves the floating label over the start icon                                                 | code comment |
| before record | Autofill sync compares with the `wa-input` value, not its own     | A value set just before only reaches the native input on the next render, and must not be overwritten by the old text                                 | code comment |
| before record | The `invalid` event is only trusted with native element internals | Polyfilled internals fire it themselves                                                                                                               | code comment |
