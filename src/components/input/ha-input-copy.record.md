---
component: Copy input
element: ha-input-copy
code:
  - src/components/input/ha-input-copy.ts
figma: "[open]"
related:
  - src/components/input/ha-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Copy input

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders an `ha-input` with a copy button next to it.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **input**: an `ha-input` with the value.
2. **reveal button**: optional icon button at the end of the input that shows or hides the masked value.
3. **copy button**: a plain, small `ha-button` with a copy icon.

### Statements

**Function** `[review]`

- `function.1` Copies the real value to the clipboard and shows a localised toast.
- `function.2` Editable by default. `readonly` makes the inner input read-only.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Masked: when a masked value is given, it is shown instead of the value until revealed.
- `state.2` Read-only: clicking the input selects its text.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The copy button text is the label, or the localised "Copy".

**Accessibility** `[review]`

- `accessibility.1` The reveal button has a localised name that says show or hide.
- `accessibility.2` Mismatch: the label goes to the copy button, and the inner input gets no label, so the input has no accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-input`, `ha-icon-button` and `ha-button`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                    | Reason                                                      | By          |
| ---------- | ----------------------------------------------------------- | ----------------------------------------------------------- | ----------- |
| 2026-12-16 | Editable by default, the JSDoc no longer calls it read-only | The URL form uses it as an editable field. Agreed on Slack. | bramkragten |
