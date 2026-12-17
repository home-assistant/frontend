---
component: Input
element: ha-input
code:
  - src/components/input/ha-input.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Input

## 1. Requirements

### Purpose

`[review]`

A text input lets people type a short value on a single line, like a name, an email address, a number or a password.

### Scope

`[review]`

Built on the Web Awesome input (`wa-input`), from the Home Assistant fork `@home-assistant/webawesome`. It renders `wa-input` inside, with shared form logic from `WaInputMixin`.

### Out of scope

`[review]`

- Text that can run over several lines.
- Picking a value from a known set.

### Anatomy

`[review]`

1. **container**: the field, filled with a line at the bottom, or outlined.
2. **label**: floats inside the field and moves up when there is a value or focus.
3. **start**: optional content before the value, like an icon or a prefix.
4. **value**: the native input where people type.
5. **end**: optional content after the value, like a suffix.
6. **clear button**: optional icon button that clears the value.
7. **password toggle**: optional icon button that shows or hides a password.
8. **hint**: helper text below the field, replaced by the validation message when invalid.

### Statements

**Function** `[review]`

- `function.1` Takes a short value on a single line.
- `function.2` The type tells the browser what kind of value to expect. That gives people the right keyboard on a phone, the right picker for a date or time, and basic validation.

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
- `state.9` Empty: the label sits inside the field, at the size of the text. When it moves up, it gets smaller.
- `state.10` Required: the field must have a value for the form to be valid.
- `state.11` Disabled: the whole field is dimmed, and the value can't be changed or focused.
- `state.12` Read-only: people can read and copy the value, but not change it.
- `state.13` Invalid: the field becomes invalid when the code marks it invalid or when a form check finds the value invalid.

**Behaviour** `[review]`

- `behaviour.1` With auto-validate, the field is checked on blur.
- `behaviour.2` Once invalid, it is checked again on every input and value change.
- `behaviour.3` Values written by a password manager without input events are picked up on focus and before validity checks.
- `behaviour.4` The label is moved past the start content and follows its width when it changes.
- `behaviour.5` Pressing Enter in the field submits the form it is in.
- `behaviour.6` The clear button shows as soon as the field has a value.

**Content** `[review]`

- `content.1` The clear and password buttons have localised names.
- `content.2` The clear and password button names fall back to English when no translations are available. This is on purpose, see the decision log.
- `content.3` The clear button is named "Clear". The password toggle is named "Show password" or "Hide password".

**Accessibility** `[review]`

- `accessibility.1` `aria-invalid` is set on the native input on every update.
- `accessibility.2` The hint is a polite live region, and becomes an alert when invalid.
- `accessibility.3` An accessible label can name the input when it has no visible label.
- `accessibility.4` Key presses on the password toggle don't bubble out of it.
- `accessibility.5` Tab moves focus to the field, then to the clear button and the password toggle when they are there. A disabled field is skipped.
- `accessibility.6` Enter or Space on the clear button or the password toggle selects that button.
- `accessibility.7` Number, date and time fields keep the keyboard behaviour of the browser for those types.
- `accessibility.8` Focus is shown only by the colour change of the field, not by a separate focus ring.
- `accessibility.9` The clear button and the password toggle of a compact outlined field are smaller targets than in the other fields.
- `accessibility.10` A screen reader announces the field with its label, and reads the hint as its description.
- `accessibility.11` Required, disabled and read-only are announced.
- `accessibility.12` A field without a label has only its placeholder to describe it.

**Integration** `[review]`

- `integration.1` The clear button and the password toggle button can be replaced through the `clear-button` and `password-toggle-button` slots.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with `WaInputMixin` that renders `wa-input` and maps its parts to Home Assistant tokens. Subclasses can add default start and end content.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A short value that people type, like a name, an email address or a port.
- A number, a date, a time, a web address or a password.

**Use something else**

- Text that can run over several lines, like a description: a textarea (`src/components/ha-textarea.record.md`).
- A value from a known set: a select box (`src/components/ha-select-box.record.md`) or a picker, like the entity picker (`src/components/entity/ha-entity-picker.record.md`).
- A value in a range, where the position matters more than the exact number: a slider (`src/components/ha-slider.record.md`).
- Building inputs from a schema: a form (`src/components/ha-form/ha-form.record.md`).
- The text and number fields of a selector: a selector (`src/components/ha-selector/ha-selector.record.md`), which shows this input.
- A search field: a search input (`src/components/input/ha-input-search.record.md`), built on this input.
- A read-only value with a copy button, like a token: a copy input (`src/components/input/ha-input-copy.record.md`), built on this input.
- Several values, like a list of URLs: a multi input (`src/components/input/ha-input-multi.record.md`), built on this input.

**Guidelines**

- Use the material appearance in forms, dialogs and settings.
- Use the outlined appearance for search and filter fields in toolbars, lists and tables, where a filled field would be too heavy.
- Pick the type that matches the value: number, email, URL, or password for anything secret.
- Give a password field the button that shows the password, so people can check what they typed.
- Use the hint for extra context, like the expected format or where to find the value. Keep it to one sentence.
- Put a unit after the value, like seconds or percent. Don't make people type the unit in the value.
- Add a clear button when people often want to start over, like in a search field.
- Always give an input a short label. Don't use a placeholder as the label: it disappears as soon as someone types.
- In the validation message, say what is wrong and how to fix it. Don't only say that the value is wrong.
- Mark the fields that are required, not the ones that are optional.

## 5. Decision log

| Date          | Decision                                                          | Reason                                                                                                                                                                                                                          | By                |
| ------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | `aria-invalid` is set on the native input by this component       | `wa-input` never sets it, and WebKit then falls back to native validity, so an empty required field is announced as invalid before anything was typed                                                                           | code comment      |
| before record | The start slot width is watched with a resize observer            | Safari can report its width as 0 on first render, which leaves the floating label over the start icon                                                                                                                           | code comment      |
| before record | Autofill sync compares with the `wa-input` value, not its own     | A value set just before only reaches the native input on the next render, and must not be overwritten by the old text                                                                                                           | code comment      |
| before record | The `invalid` event is only trusted with native element internals | Polyfilled internals fire it themselves                                                                                                                                                                                         | code comment      |
| before record | Migrated from the contributors site                               | [Text input](https://contributors.home-assistant.io/design/components/input/), contributors site commit `270b5a8`                                                                                                               | contributors site |
| 2026-12-05    | JSDoc corrected to match the code                                 | Mismatch fixed in the JSDoc: `integration.1` rewritten                                                                                                                                                                          | matthiasdebaat    |
| 2026-12-16    | English fallback when a translation is missing, on purpose        | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten       |
