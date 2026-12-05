---
component: List item option
element: ha-list-item-option
code:
  - src/components/item/ha-list-item-option.ts
figma: "[open]"
related:
  - src/components/item/ha-list-item-base.record.md
  - src/components/list/ha-list-selectable.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# List item option

## 1. Requirements

### Purpose

`[review]`

A list row that people pick, in a list people pick from.

### Scope

`[review]`

Extends `ha-list-item-base`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **checkbox**: a decorative `ha-checkbox`, in checkbox appearance.
2. **ripple**: the press and hover effect.
3. **start**: optional, an icon, image or avatar at the start of the row.
4. **headline**: the main text of the row.
5. **supporting text**: optional, a short detail below the headline.
6. **end**: optional, content at the end, like a chevron, a short value or a button.

### Statements

**Function** `[review]`

- `function.1` A row people pick in a selectable list.

**Variants** `[review]`

- `variant.1` Appearance: `line` (default) highlights the row; `checkbox` shows a checkbox.
- `variant.2` Selection position: `start` (default) or `end`, the side the checkbox sits on.

**States** `[review]`

- `state.1` Selected, in line appearance: the row gets the selected background and the primary text colour.
- `state.2` Selected, in checkbox appearance: the checkbox is checked.
- `state.3` Indeterminate: the checkbox shows the indeterminate state.
- `state.4` Active, in line appearance: the keyboard highlight shows, also on a selected row.
- `state.5` Disabled: no selected background, and the checkbox is disabled.
- `state.6` Interactive by default.

**Behaviour** `[review]`

- `behaviour.1` Selection is set by the parent selectable list, not by the row.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Has the role `option`, with `aria-selected` and `aria-disabled`.
- `accessibility.2` An indeterminate row gets a localised description that says it is partly selected.
- `accessibility.3` The checkbox is inert, so it isn't a separate control.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaListItemBase` and renders its own base with `ha-ripple` and an inert `ha-checkbox`.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- The options of a selectable list (`src/components/list/ha-list-selectable.record.md`).

**Use something else**

- A row that opens something or runs an action: a list item button (`src/components/item/ha-list-item-button.record.md`).
- A row that only shows information: a list item (`src/components/item/ha-list-item-base.record.md`).

**Guidelines**

- Keep the headline short, and put details in the supporting text. Don't put everything in a headline that gets cut off.
- Start with the text, then add only what helps people recognise a row: an icon at the start, a supporting text for a short detail, like a state or a description, or something at the end, like a short value.

## 5. Decision log

| Date          | Decision                                             | Reason                                                                                                     | By                |
| ------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | An indeterminate row is described as partly selected | The `option` role has no mixed state, and the row would otherwise read as not selected                     | code comment      |
| before record | Migrated from the contributors site                  | [List](https://contributors.home-assistant.io/design/components/list/), contributors site commit `270b5a8` | contributors site |
