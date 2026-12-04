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

The row's other parts are those of the list item (`src/components/item/ha-list-item-base.record.md`).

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
- `accessibility.2` `[open]` The inner control takes keyboard focus, so screen readers announce it as a button or link with its state. In a list, the tab stop is set on the inner control of the active row, and that host has no `tabindex`. The other rows have `tabindex="-1"` on the host, so they and the controls in their slots are not in the Tab order. Focusing the host, also with the native `focus()`, focuses the inner control.
- `accessibility.3` The inner control has `tabindex="-1"` unless the parent list makes it the tab stop, so the row can only be reached with Tab inside a list. It's used inside `ha-list-base`, `ha-list-nav`, `ha-grouped-list` and the sidebar.
- `accessibility.4` `[open]` `aria-label`, `aria-current`, `aria-expanded` and `aria-keyshortcuts` set on the host are also set on the inner control, so they are announced when it has focus. The host keeps them too.
- `accessibility.5` `[open]` The inner control comes before the start content in the DOM, and the start content is shown before it. So Tab and focus reach the row before a control in the start slot, like a play button. A screen reader reads the start content after the headline.
- `accessibility.6` `[open]` The elements that `aria-describedby` on the host points to, like a tooltip with the reorder shortcuts, also describe the inner control, so they are announced when it has focus. The host keeps the attribute too.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `HaListItemBase`, renders its own base with the control, the start content after it with CSS `order: -1`, and `ha-ripple`, and sets `interactive` to true. It overrides `setRovingTabIndex()` to set the list's tab stop on the control, marks the control `ha-list-item-control` so the list handles Enter and Space from it, and overrides `focus()` to focus the control. The shadow root delegates focus, so the native `focus()` on the host also reaches the control. Only the hosts of the other rows get `tabindex="-1"`: a negative tabindex on a host takes everything in it out of the Tab order, so the active row has none. It declares `ariaLabel`, `ariaCurrent`, `ariaExpanded` and `ariaKeyShortcuts` as properties for the host attributes and renders them on the control. It also reads `aria-describedby` from the host, looks up those IDs in the host's tree after each update and sets the elements as `ariaDescribedByElements` on the control, because an ID on the control can't point out of its shadow root.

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

- Follow the guidelines of the list item (`src/components/item/ha-list-item-base.record.md`).
- Put a chevron at the end when the row opens something.
- Use it inside `ha-list-base`, `ha-list-nav` or `ha-grouped-list`. Outside one of those lists it can't be reached with Tab.

## 5. Decision log

| Date          | Decision                                                         | Reason                                                                                                                                                       | By                |
| ------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| before record | The ripple is rendered after the control and recreated with it   | The ripple binds to the control when it connects                                                                                                             | code comment      |
| before record | Raised slot content that isn't a control still activates the row | So wrappers without controls behave like the row                                                                                                             | code comment      |
| before record | The click is passed on as a copy of the event                    | So modifier keys are kept and links can open in a new tab                                                                                                    | code comment      |
| before record | The hover uses a fast ripple duration                            | To smooth the hover when moving between controls in the row                                                                                                  | code comment      |
| before record | Icons and similar content get a negative z-index                 | Some icons are positioned, so they would otherwise sit above the hit area                                                                                    | code comment      |
| before record | Migrated from the contributors site                              | [List](https://contributors.home-assistant.io/design/components/list/), contributors site commit `270b5a8`                                                   | contributors site |
| 2026-12-16    | Only used inside a list                                          | It's used inside `ha-list-base`, `ha-list-nav`, `ha-grouped-list` and the sidebar. Outside one of those lists it can't be reached with Tab. Agreed on Slack. | bramkragten       |
