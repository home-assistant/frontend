---
component: List item button
element: ha-list-item-button
code:
  - src/components/item/ha-list-item-button.ts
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

# List item button

## 1. Requirements

### Purpose

`[review]`

A list row that opens something or runs an action. With a link it goes somewhere, otherwise it is a button. The whole row is the target.

### Scope

`[review]`

Extends `ha-list-item-base`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **control**: an inner `<a>` when there is a link, otherwise a `<button>`, around the headline and supporting text.
2. **ripple**: the press and hover effect.
3. **start**: optional, an icon, image or avatar at the start of the row.
4. **headline**: the main text of the row.
5. **supporting text**: optional, a short detail below the headline.
6. **end**: optional, content at the end, like a chevron, a short value or a button.

### Statements

**Function** `[review]`

- `function.1` An interactive row that acts as a button or a link.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Interactive by default.
- `state.2` Disabled: the button is disabled, or the link loses its address and is marked `aria-disabled`. The ripple is off.

**Behaviour** `[review]`

- `behaviour.1` The control's hit area covers the whole row.
- `behaviour.2` Start and end content sits above the hit area, so controls there stay separate. Icons, badges, plain text and empty dividers without a tabindex sit below it, so clicks on them reach the row.
- `behaviour.3` A click on raised content that isn't a control is passed to the control, with its modifier keys, so a link can open in a new tab.
- `behaviour.4` Activating from the list clicks the inner control.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Controls in the start and end slots stay separate controls for assistive technology.
- `accessibility.2` In a list, the host is the tab stop and the inner control has `tabindex="-1"`.
- `accessibility.3` Mismatch: the inner control always has `tabindex="-1"`, and only a parent list gives the host a tabindex, so outside a list the row can't be reached with Tab.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `HaListItemBase`, renders its own base with the control and `ha-ripple`, and sets `interactive` to true.

## 4. Usage

`[review]`

**When to use**

- A row that opens the next level, with a chevron at the end.
- A row that runs an action.
- The rows of a navigation list (`src/components/list/ha-list-nav.record.md`), with a link.

**Use something else**

- A row that only shows information: a list item (`src/components/item/ha-list-item-base.record.md`).
- A row people pick: a list item option (`src/components/item/ha-list-item-option.record.md`).
- Actions on one item: a dropdown (`src/components/ha-dropdown.record.md`).

**Guidelines**

- Keep the headline short, and put details in the supporting text. Don't put everything in a headline that gets cut off.
- Start with the text, then add only what helps people recognise a row: an icon at the start, a supporting text for a short detail, like a state or a description, or something at the end, like a short value.
- Put a chevron at the end when the row opens something.

## 5. Decision log

| Date          | Decision                                                         | Reason                                                                                                     | By                |
| ------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | The ripple is rendered after the control and recreated with it   | The ripple binds to the control when it connects                                                           | code comment      |
| before record | Raised slot content that isn't a control still activates the row | So wrappers without controls behave like the row                                                           | code comment      |
| before record | The click is passed on as a copy of the event                    | So modifier keys are kept and links can open in a new tab                                                  | code comment      |
| before record | The hover uses a fast ripple duration                            | To smooth the hover when moving between controls in the row                                                | code comment      |
| before record | Icons and similar content get a negative z-index                 | Some icons are positioned, so they would otherwise sit above the hit area                                  | code comment      |
| before record | Migrated from the contributors site                              | [List](https://contributors.home-assistant.io/design/components/list/), contributors site commit `270b5a8` | contributors site |
