---
component: Split panel
element: ha-split-panel
code:
  - src/components/ha-split-panel.ts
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

# Split panel

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome split panel, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **divider**: the bar between the two panels.
2. **grip**: a small pill on the divider that shows it can be dragged.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Orientation: horizontal (default) or vertical. In vertical orientation the grip lies flat.

**States** `[review]`

- `state.1` Hover and keyboard focus: the divider takes the primary colour and the grip is fully visible. Hover is only shown on devices that support hover.
- `state.2` Disabled: no hover or focus colour.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The divider is a focusable separator with arrow-key resizing and an accessible name, all from Web Awesome.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome split panel and only adds styles: divider colour, a grip and Home Assistant variables for the divider and the size limits.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                      | Reason                                                     | By           |
| ------------- | --------------------------------------------- | ---------------------------------------------------------- | ------------ |
| before record | The divider has a grip                        | So it reads as draggable                                   | code comment |
| before record | The grip can be hidden with a custom property | Consumers that slot their own divider handle don't need it | code comment |
