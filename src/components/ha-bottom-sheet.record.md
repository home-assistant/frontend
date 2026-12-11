---
component: Bottom sheet
element: ha-bottom-sheet
code:
  - src/components/ha-bottom-sheet.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Bottom sheet

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome drawer, placed at the bottom, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **handle**: a grab bar at the top that hints you can drag the sheet, hidden from assistive technology.
2. **header**: the `header` slot.
3. **body**: the scrolling default slot, with fades at the scroll edges.
4. **footer**: the `footer` slot, laid out as a row of actions.
5. **scrim**: the area behind the sheet.
6. **surface**: the sheet, with rounded corners at the top.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Flex content: the body is a flex column.
- `variant.2` The sheet uses the full width of the screen.

**States** `[review]`

- `state.1` Open or closed.
- `state.2` Prevent scrim close: the handle is hidden, swipe to close is off, and the scrim and Escape don't close it.
- `state.3` With reduced motion, the show and hide animations are near instant.

**Behaviour** `[review]`

- `behaviour.1` Swiping down fast closes it. A slow drag closes it past half its height, else it snaps back.
- `behaviour.2` A second finger cancels the drag and puts the sheet back.
- `behaviour.3` Elements marked with `data-dialog="close"` or `data-drawer="close"` close it.
- `behaviour.4` It stays open while a slider inside it is being dragged.
- `behaviour.5` On open, the slotted element with `autofocus` gets focus. In the iOS app, the app is asked to focus it.
- `behaviour.6` The sheet slides up from the bottom when it opens.
- `behaviour.7` A drag that starts in content that is scrolled down, or in a control that drags by itself, like a slider, a switch, the colour wheel or a map, moves that content and not the sheet.
- `behaviour.8` The sheet is as tall as its content, up to most of the screen, and always leaves some room free at the top.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The accessible label, `aria-labelledby` and `aria-describedby` are passed to the drawer.
- `accessibility.2` Escape is stopped from reaching parent dialogs.

**Integration** `[review]`

- `integration.1` Registers itself as an open modal while open.
- `integration.2` Nested sheets don't react to each other's hide events or touch gestures.
- `integration.3` The padding of the sheet and of its content, and the colour of the drag handle, can be set with custom properties.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with `ScrollableFadeMixin` that renders a Web Awesome drawer and adds swipe handling.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                | Reason                                                                                                                           | By                |
| ------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Hide events that bubble from nested drawers are ignored | So a picker sheet inside it doesn't close it                                                                                     | code comment      |
| before record | Touch start stops propagation                           | So parent bottom sheets don't also track the same gesture                                                                        | code comment      |
| before record | A second finger cancels the drag                        | It makes a pinch, like zooming a camera picture, which never moves the sheet                                                     | code comment      |
| before record | Migrated from the contributors site                     | [Adaptive dialog](https://contributors.home-assistant.io/design/components/adaptive-dialog/), contributors site commit `270b5a8` | contributors site |
| 2026-12-05    | JSDoc corrected to match the code                       | Mismatch fixed in the JSDoc: `integration.3` rewritten                                                                           | matthiasdebaat    |
