---
component: List item
element: ha-list-item-base
code:
  - src/components/item/ha-list-item-base.ts
figma: "[open]"
related:
  - src/components/item/ha-row-item.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# List item

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-row-item`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` A list row that a parent list can manage. Not interactive by default.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Interactive: opts the row into the parent list's roving tabindex.
- `state.2` Active: set by a list with virtual focus on the row that keyboard navigation points at. It gets the focus background.
- `state.3` Keyboard focus: a focus ring that settles in with a short animation, and a background.

**Behaviour** `[review]`

- `behaviour.1` Registers with the nearest list when connected, and unregisters when removed.
- `behaviour.2` Tells its list when it becomes disabled or interactive later on.
- `behaviour.3` Activating the row from the list clicks it.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Has the role `listitem`, unless a role is set or a subclass sets another.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaRowItem` and adds list registration, a default role and focus styles.
- The list sets the row's place in its roving tabindex with `setRovingTabIndex()`. By default it sets `tabindex` on the host. Subclasses whose inner control takes focus override it.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                 | Reason                                                               | By           |
| ------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------ |
| before record | The row tells its list when it starts or stops taking focus                              | The list only reads focusability when a row registers or unregisters | code comment |
| before record | Activation clicks the host, and subclasses that wrap a native element click that instead | So browser default actions, like following a link, run               | code comment |
