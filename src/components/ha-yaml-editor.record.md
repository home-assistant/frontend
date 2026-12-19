---
component: YAML editor
element: ha-yaml-editor
code:
  - src/components/ha-yaml-editor.ts
figma: "[open]"
related:
  - src/components/ha-code-editor.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# YAML editor

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-code-editor` in YAML mode. Converts between a value and YAML.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the editor, with a marker when required.
2. **editor**: an `ha-code-editor` with linting and entity and icon autocomplete.
3. **actions**: an optional copy button and a slot for extra actions.

### Statements

**Function** `[review]`

- `function.1` Parses the YAML on every change and reports the value, whether it is valid and a localised error with its line and column.

**Variants** `[review]`

- `variant.1` Auto update: the YAML follows the value.
- `variant.2` Read only, in dialog and without full screen are passed to the code editor.
- `variant.3` Copy to clipboard: adds a copy button that shows a toast.
- `variant.4` Field schema: passed to the code editor, which then completes, describes and lints the fields of the document. Entity, icon and Jinja completions stay on.

**States** `[review]`

- `state.1` Invalid: the code editor shows the error and marks the YAML error.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The editor is always left to right.
- `content.2` Mismatch: when the value can't be turned into YAML, a browser alert shows a hard-coded English message.

**Accessibility** `[review]`

- `accessibility.1` The label is a paragraph, not linked to the editor.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-code-editor` and `ha-button`, with `js-yaml` for parsing. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
