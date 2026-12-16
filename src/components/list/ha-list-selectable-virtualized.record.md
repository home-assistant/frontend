---
component: Virtualized selectable list
element: ha-list-selectable-virtualized
code:
  - src/components/list/ha-list-selectable-virtualized.ts
figma: "[open]"
related:
  - src/components/list/ha-list-virtualized.record.md
  - src/components/list/ha-list-selectable.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Virtualized selectable list

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-list-virtualized`. See its record. Adds selection from `SelectableMixin` in `list/ha-list-selectable-mixin.ts`, the same as `ha-list-selectable`. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` A virtualized list where rows can be selected.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The index sent with selection events is the row's index in all rows, not among the rendered ones.
- `behaviour.2` In single-select mode, only the rendered rows are deselected. The consumer keeps the selection of other rows.
- `behaviour.3` Filtering the rows doesn't change the selection of rows out of view.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Has the role `listbox`, with `aria-multiselectable`.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `HaListVirtualized` with `SelectableMixin`, and maps clicked rows to their index through the rendered range.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
