---
component: Labels picker
element: ha-labels-picker
code:
  - src/components/ha-labels-picker.ts
figma: "[open]"
related:
  - src/components/ha-label-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Labels picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Picks several labels. Wraps `ha-label-picker` and shows the chosen labels as chips.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the field.
2. **chip set**: the chosen labels as `ha-input-chip` elements, each with its label colour and optional icon.
3. **tooltip**: the label description on a chip, when it has one.
4. **add button**: an `ha-button` that opens the label picker.

### Statements

**Function** `[review]`

- `function.1` Clicking a chip opens the label detail dialog, where the label can be edited.
- `function.2` Removing a chip removes that label from the value.
- `function.3` Labels already chosen are left out of the picker.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled is passed to the picker, the chips and the add button.

**Behaviour** `[review]`

- `behaviour.1` Chosen labels are sorted by name in the user's language.
- `behaviour.2` Fires `value-changed` and `change` after a timeout, once the value is set.
- `behaviour.3` After a label is added, the picker's own value is cleared.

**Content** `[review]`

- `content.1` The add button text is localised.

**Accessibility** `[review]`

- `accessibility.1` The label is a `label` element that isn't linked to a control.

**Integration** `[review]`

- `integration.1` Opens the label detail dialog from `src/panels/config/labels/` and saves changes through the label registry.
- `integration.2` Reads the labels from the labels context, so it only works inside the app's context providers.
- `integration.4` Mismatch: `excludeLabels`, with the attribute `exclude-label`, is declared but never read.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-label-picker` with a chip set in its default slot.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                          | Reason                                                                                                 | By             |
| ---------- | --------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------- |
| 2026-12-05 | JSDoc corrected to match the code | The attribute name in the JSDoc is fixed; `integration.4` keeps only the part that is still a Mismatch | matthiasdebaat |
