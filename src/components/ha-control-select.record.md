---
component: Control select
element: ha-control-select
code:
  - src/components/ha-control-select.ts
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

# Control select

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

1. **container**: the radio group with a tinted background.
2. **option**: an icon and an optional label.

### Statements

**Function** `[review]`

- `function.1` Picks one option from a short row or column of options.

**Variants** `[review]`

- `variant.1` Horizontal (default) or vertical.
- `variant.2` Hide option label: shows only the icons.

**States** `[review]`

- `state.1` Selected: the option is filled with the select colour and its content turns to a contrasting colour.
- `state.2` Hover: the option is tinted.
- `state.3` Disabled: disabled colours, not-allowed cursor, clicks and keys are ignored.
- `state.4` Focus visible: a ring around the option.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` In the horizontal layout an option label wraps to at most two lines.

**Accessibility** `[review]`

- `accessibility.1` The container has the radiogroup role, named by the label. Options have the radio role and `aria-checked`.
- `accessibility.2` Only the selected option, or the first one, is in the tab order.
- `accessibility.3` Arrow keys move focus between options and wrap around. Space or Enter selects the focused option.
- `accessibility.4` An option's name comes from its aria label or its label, also when the label is hidden. It is also set as `title`.
- `accessibility.5` Mismatch: arrow keys only move focus and do not select, unlike a standard radio group.
- `accessibility.7` Mismatch: the container listens for focus and blur, but it has no tabindex and these events do not bubble, so those handlers do not run.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders the options itself.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                               | Reason                                                | By           |
| ------------- | ---------------------------------------------------------------------- | ----------------------------------------------------- | ------------ |
| before record | A radio group with no selection puts its first option in the tab order | So the group can still be reached with the keyboard   | code comment |
| before record | Options set a stacking context                                         | So Safari clips the background to the rounded corners | code comment |
