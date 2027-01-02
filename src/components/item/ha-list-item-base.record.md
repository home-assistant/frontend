---
component: List item
element: ha-list-item-base
code:
  - src/components/item/ha-list-item-base.ts
figma: "[open]"
related:
  - src/components/item/ha-row-item.record.md
  - src/components/list/ha-list-base.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# List item

## 1. Requirements

### Purpose

`[review]`

A list row that only shows information, like a value or a message. It does nothing when selected. It is also the base of the rows that do something and of the rows people pick.

### Scope

`[review]`

Extends `ha-row-item`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **row**: one item of the list.
2. **start**: optional, an icon, image or avatar at the start of the row.
3. **headline**: the main text of the row.
4. **supporting text**: optional, a short detail below the headline.
5. **end**: optional, content at the end, like a chevron, a short value or a button.

### Statements

**Function** `[review]`

- `function.1` A list row that a parent list can manage. Not interactive by default.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Interactive: opts the row into the parent list's roving tabindex.
- `state.2` Active: set by a list with virtual focus on the row that keyboard navigation points at. It gets the focus background.
- `state.3` Keyboard focus: a focus ring that settles in with a short animation, and a background.
- `state.4` The row shows no ripple when it is hovered or pressed.

**Behaviour** `[review]`

- `behaviour.1` Registers with the nearest list when connected, and unregisters when removed.
- `behaviour.2` Tells its list when it becomes disabled or interactive later on.
- `behaviour.3` Activating the row from the list clicks it.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Has the role `listitem`, unless a role is set or a subclass sets another.
- `accessibility.2` A disabled row is dimmed and ignores the pointer, but isn't announced as disabled, on purpose: a static row can't be operated. The button and option rows, and controls in the row, announce their own disabled state.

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

`[review]`

**When to use**

- A row that only shows information, like a value or a message.
- A row people can sort with the keyboard, but that does nothing when selected. Make it interactive, so it is in the keyboard navigation of the list.

**Use something else**

- A row that opens something or runs an action: a list item button (`src/components/item/ha-list-item-button.record.md`).
- A row people pick: a list item option (`src/components/item/ha-list-item-option.record.md`).

**Guidelines**

- Keep the headline short, and put details in the supporting text. Don't put everything in a headline that gets cut off.
- Start with the text, then add only what helps people recognise a row: an icon at the start, a supporting text for a short detail, like a state or a description, or something at the end, like a short value.

## 5. Decision log

| Date          | Decision                                                                                 | Reason                                                                                                     | By                |
| ------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | The row tells its list when it starts or stops taking focus                              | The list only reads focusability when a row registers or unregisters                                       | code comment      |
| before record | Activation clicks the host, and subclasses that wrap a native element click that instead | So browser default actions, like following a link, run                                                     | code comment      |
| before record | Migrated from the contributors site                                                      | [List](https://contributors.home-assistant.io/design/components/list/), contributors site commit `270b5a8` | contributors site |
| 2026-12-16    | A disabled row isn't announced as disabled, on purpose                                   | A static row can't be operated. Controls in the row announce their own disabled state. Agreed on Slack.    | bramkragten       |
