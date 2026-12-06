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
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# List item button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-list-item-base`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **control**: an inner `<a>` when there is a link, otherwise a `<button>`, around the headline and supporting text.
2. **ripple**: the press and hover effect.

### Statements

**Function** `[review]`

- `function.1` An interactive row that acts as a button or a link.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Interactive by default.
- `state.2` Disabled: the button is disabled, or the link loses its address and is marked `aria-disabled`. The ripple is off.
- `state.3` `[open]` Expanded or collapsed: a row that shows or hides rows below it sets `aria-expanded` on the host. The row itself looks the same; the parent shows the state, for example with a chevron in the end slot. Mismatch: the host has the `listitem` role, which doesn't support `aria-expanded`, so screen readers may not announce the state while the host has focus.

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

`[open]`

## 5. Decision log

| Date          | Decision                                                         | Reason                                                                    | By           |
| ------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------ |
| before record | The ripple is rendered after the control and recreated with it   | The ripple binds to the control when it connects                          | code comment |
| before record | Raised slot content that isn't a control still activates the row | So wrappers without controls behave like the row                          | code comment |
| before record | The click is passed on as a copy of the event                    | So modifier keys are kept and links can open in a new tab                 | code comment |
| before record | The hover uses a fast ripple duration                            | To smooth the hover when moving between controls in the row               | code comment |
| before record | Icons and similar content get a negative z-index                 | Some icons are positioned, so they would otherwise sit above the hit area | code comment |
