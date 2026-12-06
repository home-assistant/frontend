---
component: List
element: ha-list-base
code:
  - src/components/list/ha-list-base.ts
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

# List

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The base list with roving-tabindex keyboard navigation for `ha-list-item-*` rows.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **base**: the scrollable column of rows.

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

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Has the role `list` on the host.
- `accessibility.2` Mismatch: the JSDoc says the base part is a `<div role="list">`. The role is set on the host, not on that div.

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

`[open]`

## 5. Decision log

| Date          | Decision                                                    | Reason                                                                                                                           | By           |
| ------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Page up and down move 10 rows by default                    | The WAI-ARIA Authoring Practices suggest a manageable number, typically 10. Lists with a known viewport can use the visible page | code comment |
| before record | Row updates are batched to once per task                    | So rows that change focusability together cause one update                                                                       | code comment |
| before record | An active row that gets disabled is left                    | So the list keeps a tab stop                                                                                                     | code comment |
| before record | A removed active row is only dropped after the current task | A moved row registers again in the same task, a removed row does not                                                             | code comment |
| before record | Enter and Space from controls nested in a row are ignored   | So those controls handle their own keys                                                                                          | code comment |
| before record | Held arrow, Home and End keys are not ignored               | So navigation repeats while the key is held                                                                                      | code comment |
