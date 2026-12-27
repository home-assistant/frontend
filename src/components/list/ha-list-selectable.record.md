---
component: Selectable list
element: ha-list-selectable
code:
  - src/components/list/ha-list-selectable.ts
figma: "[open]"
related:
  - src/components/list/ha-list-base.record.md
  - src/components/item/ha-list-item-option.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Selectable list

## 1. Requirements

### Purpose

`[review]`

A list people pick from: one option, or several. The list owns the selection.

### Scope

`[review]`

Extends `ha-list-base`. See its record. Adds selection from `SelectableMixin` in `list/ha-list-selectable-mixin.ts`. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **list**: the container, which owns the selection.
2. **option**: one row people pick, an `ha-list-item-option`.

### Statements

**Function** `[review]`

- `function.1` A list of `ha-list-item-option` rows that can be selected.

**Variants** `[review]`

- `variant.1` Single (default): selecting a row deselects the others.
- `variant.2` Multi: each row toggles on its own.

**States** `[review]`

- `state.1` Controlled: the list only fires events and leaves the rows' selected state to the consumer.

**Behaviour** `[review]`

- `behaviour.1` A click on an option fires a selected or deselected event with its index.
- `behaviour.2` In single mode, clicking the selected row does nothing.
- `behaviour.3` Disabled options ignore clicks.
- `behaviour.4` Enter and Space select through the parent's activation, which clicks the row.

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

Extends `HaListBase` with `SelectableMixin`. The class adds nothing else.

## 4. Usage

`[review]`

**When to use**

- A set of similar options that people pick one or several from, like the days of the week or the view to show.

**Use something else**

- A list that people scan or open, but don't pick from: a list (`src/components/list/ha-list-base.record.md`).
- Picking one option from a few that need explaining: a select box (`src/components/ha-select-box.record.md`).
- Actions on one item: a dropdown (`src/components/ha-dropdown.record.md`).

**Guidelines**

- Follow the guidelines of the list (`src/components/list/ha-list-base.record.md`).

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                     | By                |
| ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [List](https://contributors.home-assistant.io/design/components/list/), contributors site commit `270b5a8` | contributors site |
