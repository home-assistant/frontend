---
component: Grid size picker
element: ha-grid-size-picker
code:
  - src/components/ha-grid-size-picker.ts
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

# Grid size picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Sets the rows and columns of a card in a grid, with two sliders and a clickable preview.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **precise mode button**: an `ha-icon-button` that switches precise mode.
2. **column slider**: a horizontal `ha-grid-layout-slider`.
3. **row slider**: a vertical `ha-grid-layout-slider`.
4. **preview**: a grid of cells with the card size drawn over it.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Precise mode: the button shows as selected, and its icon and label change.
- `state.2` The column slider is disabled for a full-width card, or when the minimum and maximum columns are the same.
- `state.3` The row slider is disabled for a card that fits its content, or when the minimum and maximum rows are the same.
- `state.4` A card that fits its content fades out at the bottom of the preview.

**Behaviour** `[review]`

- `behaviour.1` Moving a slider updates the preview straight away. The value is sent when the slider is released.
- `behaviour.2` Clicking a preview cell sets rows and columns, within the limits. A full-width card stays full width when the last column is clicked.
- `behaviour.3` Columns snap to the step. The preview only has cells for columns on the step, and on a wide grid only for every third column.
- `behaviour.4` The precise mode button asks the parent to switch the mode. It doesn't switch on its own.

**Content** `[review]`

- `content.1` The slider value texts are localised, including full width and fit content.

**Accessibility** `[review]`

- `accessibility.1` The sliders and the precise mode button have localised labels.
- `accessibility.2` The preview cells can only be clicked. They have no keyboard access or name, the sliders do the same job.

**Integration** `[review]`

- `integration.1` Loads `ha-grid-layout-slider` and the card grid size helpers from `src/panels/lovelace`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders two `ha-grid-layout-slider` elements and a table as preview.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
