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
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Dialog

## 1. Requirements

### Purpose

`[review]`

A dialog asks for a decision or input, on top of what someone was doing. Dialogs interrupt, so they are for things that need attention now: a confirmation, a short form, a choice.

### Scope

`[review]`

Built on the Web Awesome dialog `wa-dialog`, from the Home Assistant fork `@home-assistant/webawesome`. Uses `ha-dialog-header` for its header.

### Out of scope

`[review]`

- A message that doesn't block anything. That is an alert.
- Content that needs more room than a dialog has. That is a dedicated page.
- Content that people show and hide on the page. That is an expansion panel.

### Anatomy

`[review]`

1. **header**: an `ha-dialog-header` with a close button, title, subtitle and actions. Can be replaced or left out.
2. **body**: the content, which scrolls when it doesn't fit, with fades at the scroll edges.
3. **footer**: the footer slot, usually `ha-dialog-footer`, with the buttons at the bottom right.
4. **scrim**: the area behind the dialog.
5. **surface**: the dialog itself, with rounded corners and a shadow.
6. **close button**: in the top left of the header.
7. **title**: the header text, with an optional subtitle below or above it.
8. **header actions**: optional icon buttons in the top right, like help or settings.

### Statements

**Function** `[review]`

- `function.1` Shows content on top of the page and blocks the page until the dialog is closed.

**Variants** `[review]`

- `variant.1` Width: `small`, `medium` (default), `large`, `full`.
- `variant.2` Type: `standard` (default) or `alert`. On small screens a standard dialog fills the screen. An alert dialog does not.
- `variant.3` Flex content: the body becomes a flex column.
- `variant.4` Without header: no header is rendered.
- `variant.5` A standard dialog has a header with a close button.
- `variant.6` An alert dialog is for alerts and confirmations. It keeps its rounded corners on a small screen.
- `variant.7` Making a dialog an alert dialog doesn't remove the close button by itself. The confirmation dialog brings its own header without one.
- `variant.8` On a small screen, a standard dialog has no rounded corners.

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
- `behaviour.7` The dialog animates in over the scrim.
- `behaviour.8` On open, focus moves to the dialog itself when no element is marked to get it.
- `behaviour.9` The close button and a button marked as a close button close the dialog.
- `behaviour.10` When the dialog closes, focus returns to the element that opened it.
- `behaviour.11` When closing is guarded, the dialog gives a short shake instead of closing.
- `behaviour.12` The page behind the dialog doesn't scroll while it is open.
- `behaviour.13` Only the body scrolls. The header and the footer stay in place.

**Content** `[review]`

- `content.1` The close button label falls back to hard-coded English "Close" when translations are not available. This is on purpose, see the decision log.

**Accessibility** `[review]`

- `accessibility.1` The dialog is named by the accessible label or the header title text.
- `accessibility.2` Close buttons can be marked with `data-dialog="close"`.
- `accessibility.3` Tab moves focus through the dialog. Focus stays inside the dialog while it is open.
- `accessibility.4` The rest of the page can't be reached while the dialog is open.
- `accessibility.5` A dialog is announced as a dialog.
- `accessibility.6` A description can be read with the dialog, like the confirmation dialog does.
- `accessibility.7` The close button is announced as "Close", in the user's language.

**Integration** `[review]`

- `integration.1` The dialog exposes no CSS parts.
- `integration.3` The scrim is transparent unless the older scrim colour property is set.
- `integration.4` The width presets and the minimum and maximum size can be set with custom properties.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Wraps `wa-dialog` and adds the Home Assistant header, scroll fades from `ScrollableFadeMixin` and safe-area handling.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- Confirming an action, especially one that can't be undone.
- A short form, like renaming something.
- A choice someone must make before they can continue.

**Use something else**

- A message that doesn't block anything: an alert (`src/components/ha-alert.record.md`).
- Content that people show and hide on the page: an expansion panel (`src/components/ha-expansion-panel.record.md`).
- A dialog that becomes a bottom sheet on a phone: an adaptive dialog (`src/components/ha-adaptive-dialog.record.md`).

**Guidelines**

- Keep dialogs narrow. Need more room? Use a dedicated page.
- Use one of the four widths. Avoid custom sizes unless there is a clear need.
- The close button sits in the top left, on every screen size.
- Extra icon buttons, like help, settings or expand, sit in the top right. With more than two, they go into an overflow menu.
- Group the main action with **Cancel** at the bottom right.
- Alert and confirmation dialogs only have buttons, no close button.
- Every dialog with actions has a way out: on desktop a **Cancel** button and the close button, on mobile the close button.
- Guard closing when someone has changed a form in the dialog, so they don't lose work by accident. Confirmation dialogs are guarded too.
- Group a plain **Cancel** with one main action. Avoid three buttons in one dialog, especially when one of them leaves the task unfinished.
- Use the danger variant for a destructive action, not the brand colour.
- Keep button labels short: **Save**, **Delete**, **Enable**.
- People mostly read the title and the buttons. Put what matters there.
- Always give a dialog a title.
- Avoid content entered by users in the title, like a name. It can make the title unreadably long.
- Use the description for people who are unsure: explain what will happen. Keep it short.

## 5. Decision log

| Date          | Decision                                                                                               | Reason                                                                                                                                                                                                                          | By                |
| ------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | The dialog is named with the title text, not `aria-labelledby`                                         | The title lives in a shadow root that an IDREF on the inner dialog cannot reach                                                                                                                                                 | code comment      |
| before record | The autofocus search also looks inside slotted elements                                                | Wrappers like `ha-adaptive-dialog` pass their content in through slots                                                                                                                                                          | code comment      |
| before record | Only this dialog's own hide events are handled                                                         | Pickers, popovers, bottom sheets and nested dialogs also fire hide events that bubble up                                                                                                                                        | code comment      |
| before record | A dismissal from the dialog itself is blocked when prevent-scrim-close is set, wherever focus is       | A picker overlay can drop focus outside the dialog, so the Escape key never reaches it                                                                                                                                          | code comment      |
| before record | The surface is shifted by the safe-area offsets                                                        | To keep it clear of the safe areas when space is limited                                                                                                                                                                        | code comment      |
| before record | On small screens the dialog fills the full screen, not the safe area, and pads by the safe-area insets | So the surface reaches the screen edges while the content stays clear                                                                                                                                                           | code comment      |
| before record | Migrated from the contributors site                                                                    | [Dialog](https://contributors.home-assistant.io/design/components/dialog/), contributors site commit `270b5a8`                                                                                                                  | contributors site |
| 2026-12-05    | JSDoc corrected to match the code                                                                      | Mismatch fixed in the JSDoc: `integration.1` rewritten, `integration.4` rewritten                                                                                                                                               | matthiasdebaat    |
| 2026-12-08    | Invalid CSS fixed                                                                                      | Fallback `none` changed to `transparent`, which keeps today's look                                                                                                                                                              | matthiasdebaat    |
| 2026-12-15    | Dead style removed                                                                                     | The `.header-title` and `.header-title-container` styles matched no element. `ha-dialog-header` styles the title                                                                                                                | matthiasdebaat    |
| 2026-12-16    | English fallback when a translation is missing, on purpose                                             | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten       |
