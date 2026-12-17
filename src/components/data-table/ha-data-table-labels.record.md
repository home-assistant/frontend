---
component: Data table labels
element: ha-data-table-labels
code:
  - src/components/data-table/ha-data-table-labels.ts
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

# Data table labels

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows labels as `ha-label` chips on one line, with the rest behind a count.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **chips**: an `ha-label` per label that fits.
2. **count**: a `+N` label that opens an `ha-dropdown` with the hidden labels.
3. **measure layer**: a hidden copy used to measure the chip widths.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Clickable: the visible labels are buttons.

**Behaviour** `[review]`

- `behaviour.1` Labels are sorted by name.
- `behaviour.2` As many labels show as fit the width, with room kept for the count.
- `behaviour.3` It measures again on resize and when the labels change.
- `behaviour.4` Clicking a clickable label, or pressing Enter or Space on it, fires a label clicked event.
- `behaviour.5` Clicks on the count don't reach the table row.
- `behaviour.6` Mismatch: choosing a label in the dropdown fires the label clicked event, also when the labels aren't clickable.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Clickable labels get the button role and a tab stop.
- `accessibility.2` The measure layer is hidden from assistive technology.

**Integration** `[review]`

- `integration.1` Used in the list pages of `src/panels/config/`, such as automations, scripts, scenes, helpers, entities and devices.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `ha-chip-set`, `ha-label` and `ha-dropdown`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
