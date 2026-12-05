---
component: Tab group
element: ha-tab-group
code:
  - src/components/ha-tab-group.ts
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

# Tab group

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome tab group, from the Home Assistant fork `@home-assistant/webawesome`. Uses `ha-tab-group-tab` as its tab.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **nav**: the scrollable tab bar.
2. **track**: the line under, or beside, the tabs.
3. **indicator**: a border on the active tab.
4. **scroll buttons**: shown when the tabs overflow.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Placement: top, start or end. The indicator sits on the matching edge of the active tab.
- `variant.2` Tab only (default on): no tab panels are linked.
- `variant.3` Sortable: tabs can be reordered by dragging or with the keyboard.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The tab bar can be scrolled by dragging. A click that ends such a drag does not select a tab.
- `behaviour.2` When sortable, dragging the tab bar to scroll is turned off.
- `behaviour.3` On touch, a drag starts after a long press, so a swipe still scrolls the tab bar. A drag handle starts it at once.
- `behaviour.4` Auto-scrolls while dragging near an edge, in RTL too.
- `behaviour.5` It only reports a move. The owner applies the new order.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` When sortable, Alt+ArrowUp and Alt+ArrowDown move the focused tab. Up and down follow the tab order, so they work the same in RTL.
- `accessibility.2` Alt and Cmd key combinations are not taken by the tab group, so browser back and forward keep working.
- `accessibility.3` Enter and Space on a button inside a tab press that button instead of being cancelled by the tab group.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome tab group. Adds drag-to-scroll, SortableJS reordering, keyboard reordering and Home Assistant styles for the track and indicator.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                       | Reason                                                                                                    | By           |
| ------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Alt and Cmd arrow keys are stopped from reaching the tab group | Browsers use them for back and forward                                                                    | code comment |
| before record | Drag-to-scroll is off while sortable                           | Dragging the tab bar would compete with dragging a tab                                                    | code comment |
| before record | The sort direction is set from the placement                   | SortableJS guesses vertical from the tabs being block elements                                            | code comment |
| before record | The scroll container is passed to SortableJS                   | The tab bar scrolls inside the shadow root, where SortableJS can't find it                                | code comment |
| before record | Touch drags start after a delay                                | So swiping on touch screens still scrolls the tab bar                                                     | code comment |
| before record | Pointer events are turned off for SortableJS                   | A scrolling swipe ends in a pointer cancel, after which SortableJS ignores the next drag                  | code comment |
| before record | The dragged tab is put back after the drop                     | The owner renders the new order                                                                           | code comment |
| before record | The copy of the tab that a touch drag adds is removed          | The tab group would show and select it as an extra tab                                                    | code comment |
| before record | In RTL the scroll position is nudged near the start edge       | SortableJS only auto-scrolls left while the scroll position isn't zero, but an RTL tab bar starts at zero | code comment |
| before record | Enter and Space on buttons inside a tab are let through        | The tab group cancels them, so those buttons would not be pressed                                         | code comment |
