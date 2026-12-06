---
component: Adaptive dialog
element: ha-adaptive-dialog
code:
  - src/components/ha-adaptive-dialog.ts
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

# Adaptive dialog

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders `ha-dialog` on larger screens and `ha-bottom-sheet` on small or low screens.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: an `ha-dialog-header` with close button, title, subtitle and action items. Can be replaced as a whole.
2. **close button**: an `ha-icon-button` in the navigation position. Can be replaced or hidden.
3. **body**: the default slot.
4. **footer**: optional footer content.

### Statements

**Function** `[review]`

- `function.1` Shows the same content as a dialog or as a bottom sheet, depending on the viewport.

**Variants** `[review]`

- `variant.1` Mode: `dialog` or `bottom-sheet`, chosen by a media query on width and height.
- `variant.2` Type: `standard` (default) or `alert`, only in dialog mode.
- `variant.3` Width: `small`, `medium` (default), `large`, `full`, only in dialog mode.
- `variant.4` Subtitle position: `below` (default) or `above`.
- `variant.5` Flex content: the body is a flex column.

**States** `[review]`

- `state.1` Open or closed.
- `state.2` Without header: no default header.
- `state.3` Close button hidden: an empty placeholder takes its place.

**Behaviour** `[review]`

- `behaviour.1` The mode is set once when the element connects. It only follows later viewport changes when mode changes are allowed.
- `behaviour.2` Closing by the scrim can be turned off.
- `behaviour.3` Elements marked with `data-dialog="close"` close it, like the default close button.

**Content** `[review]`

- `content.1` The title and subtitle can be text or slotted content.

**Accessibility** `[review]`

- `accessibility.1` The close button uses the translated "Close" label.
- `accessibility.2` In bottom sheet mode the accessible label falls back to the header title.
- `accessibility.3` When the title is given as text, it labels the dialog unless another label is set.
- `accessibility.4` Mismatch: the close button falls back to the English "Close" when localisation isn't available.

**Integration** `[review]`

- `integration.1` Shares the current mode with its children through a context.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-dialog` or `ha-bottom-sheet` and passes its settings and slots on.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                               | Reason                                                              | By           |
| ------------- | ------------------------------------------------------ | ------------------------------------------------------------------- | ------------ |
| before record | By default the mode is set once at mount and then kept | To avoid losing state, like a form reset, when the viewport changes | code comment |
