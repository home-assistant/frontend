---
component: Expansion panel
element: ha-expansion-panel
code:
  - src/components/ha-expansion-panel.ts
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

# Expansion panel

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **summary**: the header row, a CSS part.
2. **chevron**: turns when expanded, at the start or end.
3. **leading icon**: optional icon before the header.
4. **header**: the title and secondary text, or custom header content.
5. **event and icons**: optional content after the header.
6. **content**: the default slot, rendered only while expanded.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Outlined: a border around the panel.
- `variant.2` Left chevron: the chevron is at the start.
- `variant.3` No collapse: no chevron, cannot be toggled and not focusable.

**States** `[review]`

- `state.1` Expanded: the chevron is turned and the content is shown.
- `state.2` Focused: the header gets a fill.

**Behaviour** `[review]`

- `behaviour.1` The height animates when opening and closing.
- `behaviour.2` Fires an event before and after the expanded state changes.
- `behaviour.3` Clicks and key presses that were already handled by slotted content do not toggle the panel.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The summary has the button role with `aria-expanded`. Enter and Space toggle it.
- `accessibility.2` The content is a region labelled by the summary and hidden from assistive tech while collapsed.
- `accessibility.3` Mismatch: the summary points to `sect1` with `aria-controls`, but no element has that id.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with its own layout.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                           | Reason                                      | By           |
| ------------- | -------------------------------------------------- | ------------------------------------------- | ------------ |
| before record | When expanding, it waits a render before measuring | To allow for dynamic content to be rendered | code comment |
