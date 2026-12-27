---
component: Sources picker
element: ha-sources-picker
code:
  - src/components/ha-sources-picker.ts
figma: "[open]"
related:
  - src/components/ha-target-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Sources picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-target-picker`. Adds a description for the empty state and counts only what the page's filters keep.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **description**: optional text shown while no target is picked.
2. **target picker**: an `ha-target-picker` that also counts secondary entities.

### Statements

**Function** `[review]`

- `function.1` Picks the targets a page shows. Meant to sit in an `ha-filter-pane`, above the filters that narrow them down.
- `function.2` The target picker counts every entity of a target, secondary ones included, and only those the page's type and integration filters keep.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Empty: shows the description, when one is given.
- `state.2` Disabled is passed to the target picker.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` The host is `display: contents`, so the filter pane lays out its sections.
- `integration.2` The same file exports helpers and styles for the filters that follow the picker in the pane.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-target-picker` and an optional description. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                  | Reason                                                                     | By           |
| ------------- | --------------------------------------------------------- | -------------------------------------------------------------------------- | ------------ |
| before record | The host does not lay out its sections                    | The pane does, so an expanded filter panel can use the height that is left | code comment |
| before record | The picker has no top padding while the description shows | The description already spaces it from the pane header                     | code comment |
