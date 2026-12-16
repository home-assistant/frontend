---
component: List
element: ha-list-base
code:
  - src/components/list/ha-list-base.ts
figma: "[open]"
related:
  - src/components/item/ha-list-item-base.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# List

## 1. Requirements

### Purpose

`[review]`

A list shows a set of similar rows that people scan or open, like the devices in an area. Every row has the same structure, so the eye can run down the rows and find what it needs. This is the plain list container: the rows go inside it.

### Scope

`[review]`

Built on `LitElement`. The base list with roving-tabindex keyboard navigation for `ha-list-item-*` rows.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **list**: the container, the scrollable column of rows. It has no padding of its own.
2. **row**: one item of the list, an `ha-list-item-*` row.

### Statements

**Function** `[review]`

- `function.1` Holds list rows and moves keyboard focus between them.

**Variants** `[review]`

- `variant.1` Wrap focus: arrow keys wrap at the ends.
- `variant.2` Virtual focus: focus stays outside the list, and the list marks the active row instead.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Arrow up and down move one row. Home and End go to the first and last row. Page up and down move 10 rows.
- `behaviour.2` Enter and Space activate the active row and fire `ha-list-activated`.
- `behaviour.3` Rows that aren't interactive or are disabled are skipped.
- `behaviour.4` Only the active row is in the tab order.
- `behaviour.5` Clicking or focusing a row makes it the active row.
- `behaviour.6` The active row follows when rows are added, removed or reordered.
- `behaviour.7` If the active row is disabled, the first focusable row becomes active.
- `behaviour.8` Rows register through events, so they can be nested at any depth and across shadow roots. They are sorted in document order.
- `behaviour.9` With virtual focus, the list ignores keys, and the element that has focus moves the active row.
- `behaviour.10` Key presses from text fields, from controls inside a row, while composing text, and held Enter or Space are ignored.
- `behaviour.11` With virtual focus, the row the keyboard points at is scrolled into view.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Has the role `list` on the host.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that tracks registered rows and binds keys with `tinykeys`. Subclasses change the host role and the render.
- It sets the tab order through each row's `setRovingTabIndex()`. Enter and Space are handled when they come from a row or from an inner control marked `ha-list-item-control`. Repeated Enter and Space from such a control are cancelled, so a held key doesn't click it again.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A set of similar items that people scan or open.
- Rows that only show information, like a value or a message.

**Use something else**

- A list people pick from: a selectable list (`src/components/list/ha-list-selectable.record.md`).
- A list of places people go to: a navigation list (`src/components/list/ha-list-nav.record.md`).
- Actions on one item: a dropdown (`src/components/ha-dropdown.record.md`).
- Picking one option from a few that need explaining: a select box (`src/components/ha-select-box.record.md`).
- Content that people show and hide: an expansion panel (`src/components/ha-expansion-panel.record.md`).

**Guidelines**

- Pick the container by what the list means, then the row by what it does.

## 5. Decision log

| Date          | Decision                                                    | Reason                                                                                                                           | By                |
| ------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Page up and down move 10 rows by default                    | The WAI-ARIA Authoring Practices suggest a manageable number, typically 10. Lists with a known viewport can use the visible page | code comment      |
| before record | Row updates are batched to once per task                    | So rows that change focusability together cause one update                                                                       | code comment      |
| before record | An active row that gets disabled is left                    | So the list keeps a tab stop                                                                                                     | code comment      |
| before record | A removed active row is only dropped after the current task | A moved row registers again in the same task, a removed row does not                                                             | code comment      |
| before record | Enter and Space from controls nested in a row are ignored   | So those controls handle their own keys                                                                                          | code comment      |
| before record | Held arrow, Home and End keys are not ignored               | So navigation repeats while the key is held                                                                                      | code comment      |
| before record | Migrated from the contributors site                         | [List](https://contributors.home-assistant.io/design/components/list/), contributors site commit `270b5a8`                       | contributors site |
| 2026-12-05    | JSDoc corrected to match the code                           | Mismatch fixed in the JSDoc: `accessibility.2` removed                                                                           | matthiasdebaat    |
