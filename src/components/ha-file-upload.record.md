---
component: File upload
element: ha-file-upload
code:
  - src/components/ha-file-upload.ts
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

# File upload

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **drop zone**: a label with a dashed border.
2. **button**: an `ha-button` that opens the file picker.
3. **secondary**: text below the button.
4. **supports**: optional text on supported files.
5. **file row**: the file name and size with a delete button, once picked.
6. **progress**: a header, percentage and progress bar while uploading.

### Statements

**Function** `[review]`

- `function.1` Picks a file by button or drag and drop and shows upload progress.

**Variants** `[review]`

- `variant.1` Multiple: accepts more than one file.

**States** `[review]`

- `state.1` Empty: the button, secondary text and supported files text.
- `state.2` With value: one row per file, or the value text if it is a string.
- `state.3` Dragged: the border turns solid in the primary colour with a tint.
- `state.4` Uploading: a label and a progress bar, indeterminate without progress.
- `state.5` Disabled: pointer events are off and colours are dimmed.

**Behaviour** `[review]`

- `behaviour.1` Without multiple, only the first dropped file is used.
- `behaviour.2` Can open the file picker on first render.
- `behaviour.3` Clicking a file row opens the picker again.

**Content** `[review]`

- `content.1` Default texts are localised. The percentage uses the locale's spacing.

**Accessibility** `[review]`

- `accessibility.1` The delete button is named by the delete label or a localised default.
- `accessibility.2` Mismatch: disabled only turns off pointer events. The button can still be reached and used with the keyboard.
- `accessibility.3` Mismatch: the file row opens the picker on click but is not focusable.

**Integration** `[review]`

- `integration.1` Mismatch: the file-picked event is typed as an array of files, but a pick from the dialog passes a `FileList`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with a hidden native file input. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                         | Reason                                                    | By           |
| ------------- | ---------------------------------------------------------------- | --------------------------------------------------------- | ------------ |
| before record | The native input is reset when the value is cleared from outside | So picking the same file again still fires a change event | code comment |
