---
component: Dialog
element: ha-dialog
code:
  - src/components/ha-dialog.ts
figma: "[open]"
related:
  - src/components/ha-dialog-header.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Dialog

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome dialog `wa-dialog`, from the Home Assistant fork `@home-assistant/webawesome`. Uses `ha-dialog-header` for its header.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: an `ha-dialog-header` with a close button, title, subtitle and actions. Can be replaced or left out.
2. **body**: the scrollable content, with fades at the scroll edges.
3. **footer**: the footer slot, usually `ha-dialog-footer`.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Width: `small`, `medium` (default), `large`, `full`.
- `variant.2` Type: `standard` (default) or `alert`. On small screens a standard dialog fills the screen. An alert dialog does not.
- `variant.3` Flex content: the body becomes a flex column.
- `variant.4` Without header: no header is rendered.

**States** `[review]`

- `state.1` Fullscreen: set by a fullscreen event from the content. The change is animated with a view transition when open.
- `state.2` Scrolled: the header shows a border once the body is scrolled.

**Behaviour** `[review]`

- `behaviour.1` Clicking the scrim or pressing Escape closes the dialog, unless prevent-scrim-close is set.
- `behaviour.2` On open, it focuses the element with `autofocus`, also inside slotted wrappers.
- `behaviour.3` In the iOS app, focusing is handed to the app.
- `behaviour.4` Fires opened, after-show and closed events. Hide events from nested overlays are ignored.
- `behaviour.5` Animations are turned off when reduced motion is preferred.
- `behaviour.6` Registers itself as an open modal while shown.

**Content** `[review]`

- `content.1` Mismatch: the close button label falls back to hard-coded English "Close" when translations are not available.

**Accessibility** `[review]`

- `accessibility.1` The dialog is named by the accessible label or the header title text.
- `accessibility.2` Close buttons can be marked with `data-dialog="close"`.

**Integration** `[review]`

- `integration.1` Mismatch: the JSDoc lists the CSS parts dialog, header, body and footer, but the component exposes no parts.
- `integration.2` Mismatch: styles for `.header-title` read title font custom properties, but no element has that class, so those properties have no effect.
- `integration.3` Mismatch: the scrim colour falls back to `none`, which is not a valid colour.
- `integration.4` Mismatch: the code reads custom properties for width presets and min and max size that the JSDoc does not list.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Wraps `wa-dialog` and adds the Home Assistant header, scroll fades from `ScrollableFadeMixin` and safe-area handling.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                               | Reason                                                                                   | By           |
| ------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------ |
| before record | The dialog is named with the title text, not `aria-labelledby`                                         | The title lives in a shadow root that an IDREF on the inner dialog cannot reach          | code comment |
| before record | The autofocus search also looks inside slotted elements                                                | Wrappers like `ha-adaptive-dialog` pass their content in through slots                   | code comment |
| before record | Only this dialog's own hide events are handled                                                         | Pickers, popovers, bottom sheets and nested dialogs also fire hide events that bubble up | code comment |
| before record | A dismissal from the dialog itself is blocked when prevent-scrim-close is set, wherever focus is       | A picker overlay can drop focus outside the dialog, so the Escape key never reaches it   | code comment |
| before record | The surface is shifted by the safe-area offsets                                                        | To keep it clear of the safe areas when space is limited                                 | code comment |
| before record | On small screens the dialog fills the full screen, not the safe area, and pads by the safe-area insets | So the surface reaches the screen edges while the content stays clear                    | code comment |
