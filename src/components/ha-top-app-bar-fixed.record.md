---
component: Top app bar fixed
element: ha-top-app-bar-fixed
code:
  - src/components/ha-top-app-bar-fixed.ts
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

# Top app bar fixed

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` page layout with a fixed top bar and a scrolling content area.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **navigation**: a menu button, a back button or a slotted icon.
2. **title**: the slotted page title.
3. **actions**: slotted action items at the end of the bar.
4. **sub row**: an optional second row under the bar.
5. **content**: the default slot, scrolling under the bar.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Back button: shows a back button instead of the menu button.
- `variant.2` Centre title: the title is centred.
- `variant.3` Narrow: less title padding and safe areas on the start side.

**States** `[review]`

- `state.1` Scrolled: the bar gets a shadow once the content has scrolled.
- `state.2` The sub row only shows when something non-empty is slotted in it.

**Behaviour** `[review]`

- `behaviour.1` The back button goes back in history.
- `behaviour.2` The content area starts below the bar and the sub row, and follows the sub row's height.
- `behaviour.3` The scroll container can be replaced.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The bar is a `header` landmark.
- `accessibility.2` Mismatch: the actions section has `role="toolbar"`, but there is no arrow-key handling that the role implies.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with its own layout. Its styles are exported so subclasses can reuse them.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
