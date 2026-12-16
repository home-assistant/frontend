---
component: Categories filter
element: ha-filter-categories
code:
  - src/components/ha-filter-categories.ts
figma: "[open]"
related:
  - src/components/ha-expansion-panel.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Categories filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-expansion-panel` and `ha-list-selectable`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: the localised title, a count badge and a clear button.
2. **list**: a checkbox option per category, with its icon and a menu.
3. **menu**: edit and delete actions for a category.
4. **add button**: creates a category.

### Statements

**Function** `[review]`

- `function.1` Filters items by category, and adds, edits and deletes categories of a scope.

**Variants**

`[open]`

**States** `[review]`

- `state.1` The badge and clear button only show when at least one category is selected.
- `state.2` Expanded: the panel fills the rest of the filter pane.

**Behaviour** `[review]`

- `behaviour.1` Subscribes to the categories of the scope while connected.
- `behaviour.2` Delete asks for confirmation. A deleted category is removed from the value.
- `behaviour.3` Edit and add open the category dialog.

**Content** `[review]`

- `content.1` A category without an icon shows a tag icon.
- `content.2` Mismatch: a failed delete shows a browser alert with the hard-coded English text "Failed to delete".

**Accessibility** `[review]`

- `accessibility.1` The list is named by the localised title. The menu button is named "menu", localised.
- `accessibility.2` The clear button sits inside the panel header, which has the button role.
- `accessibility.3` Mismatch: unlike `ha-filter-devices`, the clear button has no key handler, so Enter or Space on it also reaches the panel header's toggle handling.

**Integration** `[review]`

- `integration.1` Fires `data-table-filter-changed` for the data table filter pane.
- `integration.2` Depends on the category detail dialog in `src/panels/config/category/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with the shared filter panel controller and styles. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                 | Reason                                                                                                    | By           |
| ------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Enter and Space on a category menu do not reach the list | The list toggles the focused row on these keys, which would pick the category instead of opening its menu | code comment |
