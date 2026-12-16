---
component: Textarea
element: ha-textarea
code:
  - src/components/ha-textarea.ts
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

# Textarea

## 1. Requirements

### Purpose

`[review]`

A textarea lets people enter free text that can be longer than a single line, like the description of an automation or a message to send to a voice assistant.

### Scope

`[review]`

Wraps the Web Awesome textarea, from the Home Assistant fork `@home-assistant/webawesome`, with the shared input mixin.

### Out of scope

`[review]`

- A short value on a single line.
- Code or YAML.

### Anatomy

`[review]`

1. **label**: the floating label, from the property or the label slot.
2. **container**: the filled field, with a line at the bottom.
3. **text**: the native textarea where people type.
4. **hint**: helper text, or the validation message when invalid.

### Statements

**Function** `[review]`

- `function.1` Takes free text that can run over several lines.

**Variants** `[review]`

- `variant.1` Resize: `none` (default), `vertical`, `horizontal`, `both`, `auto`. `auto` grows with the content up to a maximum height, then scrolls.
- `variant.2` A textarea that does not grow has a fixed height, in rows of text.

**States** `[review]`

- `state.1` Focus: the label and the bottom line take the primary colour. Focus styling can also be set from code.
- `state.2` Filled: the label is raised.
- `state.3` Invalid: the bottom line uses the danger colour and the hint shows the validation message.
- `state.4` Disabled: the disabled background and a not-allowed cursor.
- `state.5` Required: a marker after the label.
- `state.6` Hover: the hover background.
- `state.8` Empty: the label sits inside the field, at the size of the text. When it moves up, it gets smaller.
- `state.9` With a placeholder, the label is always up.
- `state.10` The label has the background of the field, so text that scrolls under it stays readable.
- `state.11` Focus: the line at the bottom gets thicker.
- `state.12` Required: the field must have text for the form to be valid.
- `state.13` Disabled: the field is dimmed, and the text can't be changed or focused.
- `state.14` Read-only: people can read and copy the text, but not change it.
- `state.15` Invalid: the label turns to the danger colour. The field becomes invalid when the code marks it invalid or when a form check finds the text invalid. It turns valid again as soon as people type valid text.

**Behaviour** `[review]`

- `behaviour.1` Key presses don't bubble out of the component.
- `behaviour.2` With auto-validate, it validates on blur.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The hint is a polite live region, and becomes an alert while the field is invalid.
- `accessibility.2` Tab moves focus to the textarea and away from it. A disabled textarea is skipped.
- `accessibility.3` Enter starts a new line.
- `accessibility.4` Focus is shown only by the colour change of the line at the bottom and the label, not by a separate focus ring.
- `accessibility.5` The field is as wide as its container.
- `accessibility.6` A screen reader announces the textarea with its label, and reads the hint as its description.
- `accessibility.7` Required, disabled and read-only are announced.
- `accessibility.8` Without a label, only the placeholder describes the textarea.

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

`[review]`

**When to use**

- Free text that can run over several lines, like a description, notes or a message.

**Use something else**

- A short value on a single line, like a name: a text input (`src/components/input/ha-input.record.md`).
- Code or YAML: the code editor (`src/components/ha-code-editor.record.md`).
- Building fields from a schema: a form (`src/components/ha-form/ha-form.record.md`).
- Multi-line text in a form from a schema: the text selector (`src/components/ha-selector/ha-selector-text.record.md`), which shows a textarea when it is multiline.

**Guidelines**

- Let the textarea grow with its content in most cases. That keeps a short text compact, without hiding a long one.
- Use a fixed height when you know roughly how much text to expect, and want the space to be there from the start.
- Use the hint for anything that helps people write the text, like whether formatting is supported.
- Always give a textarea a short label, like **Description**, **Notes** or **Message**. Don't use a placeholder as the label: it disappears once people start typing.
- In the validation message, say what is wrong and how to fix it. Don't only say that the text is wrong.

## 5. Decision log

| Date          | Decision                                               | Reason                                                                                                              | By                |
| ------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | The size adjuster is capped at the same maximum height | It shares a grid cell with the textarea, so without the cap it pushes the textarea down instead of scrolling        | code comment      |
| before record | Migrated from the contributors site                    | [Textarea](https://contributors.home-assistant.io/design/components/textarea/), contributors site commit `270b5a8`  | contributors site |
| 2026-12-15    | Style that never applied fixed                         | `resize` is now reflected, so `auto` also works when set as a property. `state.7` removed, `variant.1` describes it | matthiasdebaat    |
