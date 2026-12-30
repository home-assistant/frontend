---
component: Adaptive dialog
element: ha-adaptive-dialog
code:
  - src/components/ha-adaptive-dialog.ts
figma: "[open]"
related:
  - src/components/ha-dialog.record.md
  - src/components/ha-bottom-sheet.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Adaptive dialog

## 1. Requirements

### Purpose

`[review]`

The adaptive dialog is a dialog that fits the screen it is on. On a large screen, it is a regular dialog in the middle of the window. On a phone or a short screen, it slides up from the bottom as a bottom sheet, where it is easy to reach with a thumb and easy to swipe away. Everything else works like a dialog: the same header, body and footer, and the same guidelines for titles and buttons.

### Scope

`[review]`

A `LitElement` that renders `ha-dialog` on larger screens and `ha-bottom-sheet` on small or low screens.

### Out of scope

`[review]`

- A dialog that doesn't need the bottom sheet, like one that is only used on large screens. That is a regular dialog.

### Anatomy

`[review]`

1. **header**: an `ha-dialog-header` with close button, title, subtitle and action items. Can be replaced as a whole.
2. **close button**: an `ha-icon-button` in the navigation position. Can be replaced or hidden.
3. **body**: the default slot, with the content, which scrolls when it doesn't fit.
4. **footer**: optional footer content, with the buttons at the bottom.

### Statements

**Function** `[review]`

- `function.1` Shows the same content as a dialog or as a bottom sheet, depending on the viewport.

**Variants** `[review]`

- `variant.1` Mode: `dialog` or `bottom-sheet`, chosen by a media query on width and height.
- `variant.2` Type: `standard` (default) or `alert`, only in dialog mode.
- `variant.3` Width: `small`, `medium` (default), `large`, `full`, only in dialog mode.
- `variant.4` Subtitle position: `below` (default) or `above`.
- `variant.5` Flex content: the body is a flex column.
- `variant.6` Dialog mode is used on a screen that is both wide and tall enough. Bottom sheet mode is used on a narrow or a short screen.

**States** `[review]`

- `state.1` Open or closed.
- `state.2` Without header: no default header.
- `state.3` Close button hidden: an empty placeholder takes its place.

**Behaviour** `[review]`

- `behaviour.1` The mode is set once when the element connects. It only follows later viewport changes when mode changes are allowed.
- `behaviour.2` Closing by the scrim can be turned off.
- `behaviour.3` Elements marked with `data-dialog="close"` close it, like the default close button.
- `behaviour.4` The close button, Escape and selecting the scrim close it, in both modes.
- `behaviour.5` When closing is guarded, like with a form that has changes, Escape doesn't close it either, in both modes.

**Content** `[review]`

- `content.1` The title and subtitle can be text or slotted content.

**Accessibility** `[review]`

- `accessibility.1` The close button uses the translated "Close" label.
- `accessibility.2` In bottom sheet mode the accessible label falls back to the header title.
- `accessibility.3` When the title is given as text, it labels the dialog unless another label is set.
- `accessibility.4` The close button falls back to the English "Close" when localisation isn't available. This is on purpose, see the decision log.
- `accessibility.5` In both modes, Tab moves through the content.
- `accessibility.6` Swiping is never the only way to close a bottom sheet: the close button is always there, unless a dialog hides it on purpose.
- `accessibility.7` It is announced as a dialog, in both modes.

**Integration** `[review]`

- `integration.1` Shares the current mode with its children through a context.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-dialog` or `ha-bottom-sheet` and passes its settings and slots on.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- Forms and other input that need to work well on a phone.
- Content that benefits from the full width of a small screen.
- A dialog that should behave the same way on desktop and mobile.

**Use something else**

- A dialog that doesn't need the bottom sheet, like one that is only used on large screens: a dialog (`src/components/ha-dialog.record.md`). The confirmation dialogs are regular dialogs.
- A dialog that opens next to the element that opened it on a large screen: an adaptive popover (`src/components/ha-adaptive-popover.record.md`).

**Guidelines**

- Follow the guidelines of the dialog: a clear title, a short body, and one main action next to **Cancel**.
- Put the buttons in the footer, with the main action as an accent button and **Cancel** as a plain button.
- Make header actions, like help or settings, icon buttons or a menu.
- Keep the content short enough to work on a phone. If it needs a lot of scrolling on a small screen, it probably needs a page.

## 5. Decision log

| Date          | Decision                                                   | Reason                                                                                                                                                                                                                          | By                |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | By default the mode is set once at mount and then kept     | To avoid losing state, like a form reset, when the viewport changes                                                                                                                                                             | code comment      |
| before record | Migrated from the contributors site                        | [Adaptive dialog](https://contributors.home-assistant.io/design/components/adaptive-dialog/), contributors site commit `270b5a8`                                                                                                | contributors site |
| 2026-12-16    | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten       |
