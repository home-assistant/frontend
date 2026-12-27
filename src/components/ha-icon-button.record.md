---
component: Icon button
element: ha-icon-button
code:
  - src/components/ha-icon-button.ts
figma: "[open]"
related:
  - src/components/ha-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Icon button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-button`, with the plain appearance and the neutral variant, and on `ha-svg-icon`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **button**: an inner `ha-button`, square and round.
2. **icon**: an `ha-svg-icon` drawn from an SVG path.
3. **slot**: other icon content, used when there is no SVG path.
4. **state layer**: an overlay in the current colour, shown on hover and when selected.

### Statements

**Function** `[review]`

- `function.1` It can render as a link.

**Variants** `[review]`

- `variant.1` One size. No size variants.

**States** `[review]`

- `state.1` Disabled: passed to the inner button. No hover layer.
- `state.2` Selected: the state layer shows.
- `state.3` Hover: the state layer shows, only on devices that support hover and not while disabled.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Takes an icon as an SVG path. Other icons, like `ha-icon`, go in the slot.

**Accessibility** `[review]`

- `accessibility.1` The label is the accessible name and the tooltip. The tooltip can be turned off on its own.
- `accessibility.2` The label, `aria-haspopup` and `aria-pressed` go to the inner button, not the host.
- `accessibility.3` The icon is hidden from assistive technology.
- `accessibility.4` Focus moves to the inner button.

**Integration** `[review]`

- `integration.2` The inline padding falls back to the small theme spacing when it isn't set.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Renders an `ha-button` and an `ha-svg-icon`. It does not extend `ha-button`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                         | Reason                                                                                        | By             |
| ------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------- |
| before record | The label is passed to `ha-button` as properties, not attributes | As attributes on the `ha-button` host, screen readers also announce the host as a named group | code comment   |
| before record | `aria-haspopup` and `aria-pressed` are set as properties         | So only the inner `<button>` gets the attribute                                               | code comment   |
| 2026-12-08    | Invalid CSS fixed                                                | Fallback wrapped in `var()`                                                                   | matthiasdebaat |
