---
component: Label picker
element: ha-label-picker
code:
  - src/components/ha-label-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Label picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`. Picks one label, and can create a new one.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **add button**: shown while no label is picked.
2. **field**: the picker field with the picked label. Can be replaced through the default slot.
3. **label row**: a list row with the label and a colour swatch.
4. **add row**: a row to add a new label, with a plus icon.

### Statements

**Function** `[review]`

- `function.1` Lists labels. It can show only labels used by matching devices or entities, by domain, device class or a filter function.
- `function.2` Labels can be excluded by id.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Without a value it shows an add button, not a field.

**Behaviour** `[review]`

- `behaviour.1` The add row suggests the typed name when no label has that name. Picking it opens the label detail dialog.
- `behaviour.2` A new label is picked once it appears in the registry. When creating fails, an alert shows the error.
- `behaviour.3` The value change is sent in the next task, not straight away.

**Content** `[review]`

- `content.1` The placeholder, add, empty and not-found texts are localised. The not-found text shows the search term in bold.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Opens the label detail dialog from `src/panels/config/labels`.
- `integration.2` The attribute for labels to leave out is `exclude-label`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker` and gives it the items, the row renderer and the search keys. It reads labels, registries, states and the API from context. The colour swatch in the label row comes from `renderColorBadge` in `src/common/color/render-color-badge.ts`, shared with the labels table, the object selector and the colour picker.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                          | Reason                                                 | By             |
| ---------- | --------------------------------- | ------------------------------------------------------ | -------------- |
| 2026-12-05 | JSDoc corrected to match the code | Mismatch fixed in the JSDoc: `integration.2` rewritten | matthiasdebaat |
