---
component: Icon button toolbar
element: ha-icon-button-toolbar
code:
  - src/components/ha-icon-button-toolbar.ts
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

# Icon button toolbar

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A bar of icon buttons and dividers in an `ha-icon-button-group`, placed over the top of its parent.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **group**: an `ha-icon-button-group` with a transparent track.
2. **button**: an `ha-icon-button` with an optional `ha-tooltip`.
3. **divider**: a separator between buttons.

### Statements

**Function** `[review]`

- `function.1` Renders buttons from a list of items. A text item becomes a divider.

**Variants**

`[open]`

**States** `[review]`

- `state.1` A button can be disabled. The tooltip only shows when the item has one.

**Behaviour** `[review]`

- `behaviour.1` Each button runs its item's action on click.
- `behaviour.2` The buttons sit at the end of the bar.
- `behaviour.3` Mismatch: finding buttons by a selector looks inside each button's own children, which are empty, so it never finds a match.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Each button takes the item's label as name. Dividers have the separator role.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-icon-button-group`, `ha-icon-button` and `ha-tooltip`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                           | Reason                        | By           |
| ------------- | -------------------------------------------------- | ----------------------------- | ------------ |
| before record | Buttons have a pointer cursor and no tap highlight | So they can be clicked on iOS | code comment |
