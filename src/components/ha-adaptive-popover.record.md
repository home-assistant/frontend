---
component: Adaptive popover
element: ha-adaptive-popover
code:
  - src/components/ha-adaptive-popover.ts
figma: "[open]"
related:
  - src/components/ha-adaptive-dialog.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Adaptive popover

## 1. Requirements

### Purpose

`[review]`

The adaptive popover is a close relative of the adaptive dialog. On a large screen, it opens as a popover next to the element that opened it, instead of in the middle of the window. On a small screen, or when there is no element to anchor to, it behaves like the adaptive dialog.

### Scope

`[review]`

Extends `ha-adaptive-dialog`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **popover**: a Web Awesome popover anchored to an element, without an arrow.
2. **header**: the same header as the parent, or the `header` slot.
3. **body**: the scrolling default slot.
4. **footer**: optional footer content.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Popover: used in dialog mode when an anchor element is set. Without an anchor, or in bottom sheet mode, it renders like the parent.
- `variant.2` Width: `small`, `medium` (default), `large`, `full`, as in the parent.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Opens on the next animation frame after it becomes open.
- `behaviour.2` Locks page scrolling while the popover is open.
- `behaviour.3` Elements marked with `data-dialog="close"` or `data-popover="close"` close it.
- `behaviour.4` A press outside the popover body closes it. When closing by the scrim is turned off, the popover pulses instead.
- `behaviour.5` After it opens, the slotted element with `autofocus` gets focus.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The popover is a modal dialog and traps focus.
- `accessibility.2` Mismatch: in popover mode `accessibleLabel` isn't used. A popover with its title in a slot has no accessible name unless `aria-labelledby` is set.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaAdaptiveDialog` with `ScrollLockMixin` and renders a Web Awesome popover when an anchor is set.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A dialog that belongs next to the element that opened it, like the date picker.

**Use something else**

- A dialog with no element to open next to: an adaptive dialog (`src/components/ha-adaptive-dialog.record.md`).

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                                           | By                |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [Adaptive dialog](https://contributors.home-assistant.io/design/components/adaptive-dialog/), contributors site commit `270b5a8` | contributors site |
