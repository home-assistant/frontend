---
component: Alert
element: ha-alert
code:
  - src/components/ha-alert.ts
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

# Alert

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` with its own layout.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: the type icon, or the `icon` slot.
2. **title**: optional bold text.
3. **message**: the default slot.
4. **action**: the `action` slot, or a dismiss button.
5. **tint**: a background layer in the type colour.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Type: `info` (default), `warning`, `error`, `success`.
- `variant.2` Narrow: the action moves below the message.

**States** `[review]`

- `state.1` Dismissable: shows a close button. The alert doesn't hide itself, it only fires an event.
- `state.2` Without a title, the icon is centred.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Long words in the message wrap anywhere.
- `content.2` A slotted list has no extra margin.

**Accessibility** `[review]`

- `accessibility.1` Every type has the `alert` role, so it is announced when it appears.
- `accessibility.2` The dismiss button has a translated label.
- `accessibility.4` Mismatch: the alert is set to left to right unless the title is detected as right to left. An alert with no title is left to right, even in a right-to-left interface.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders an `ha-svg-icon` and an optional `ha-icon-button`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
