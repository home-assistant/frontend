---
component: Target picker item group
element: ha-target-picker-item-group
code:
  - src/components/target-picker/ha-target-picker-item-group.ts
figma: "[open]"
related:
  - src/components/target-picker/ha-target-picker-item-row.record.md
  - src/components/ha-expansion-panel.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Target picker item group

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A collapsible group of picked targets of one type in the target picker.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: the localised type name, with the item count while collapsed.
2. **list**: an `ha-list-base` with one `ha-target-picker-item-row` for each picked item.
3. **exclusion rows**: rows for the exclusions of an item, right after it.

### Statements

**Function** `[review]`

- `function.1` Groups the picked entities, devices, areas or labels of a target under one heading.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Collapsed: the list is hidden and the header shows how many items the group holds.

**Behaviour** `[review]`

- `behaviour.1` Passes the filters and exclusions to each row.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Gets localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-expansion-panel`, `ha-list-base` and `ha-target-picker-item-row`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
