---
component: Button toggle group
element: ha-button-toggle-group
code:
  - src/components/ha-button-toggle-group.ts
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

# Button toggle group

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A Web Awesome button group with one `ha-button` per option.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Picks one active option from a row of buttons.

**Variants** `[review]`

- `variant.1` Size: `s`, `m` (default).
- `variant.2` Variant: `brand` (default), `neutral`, `success`, `warning`, `danger`. The active button can use its own variant.
- `variant.3` Full width: the buttons share the width.
- `variant.4` No wrap: the buttons stay on one line.
- `variant.5` `[open]` Show labels: buttons with an icon show the icon and their label.

**States** `[review]`

- `state.1` Active: accent appearance and pressed. Others: filled appearance.
- `state.2` Disabled: all buttons are disabled.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Each button shows an icon or its label. The label is also the tooltip.
- `content.2` `[open]` With show labels, a button with an icon shows the icon followed by its label. The page decides when to turn labels off, for example when space is short, so a narrow screen shows icons only.

**Accessibility** `[review]`

- `accessibility.1` Each button is a toggle button with `aria-pressed`.

**Integration** `[review]`

- `integration.1` `buttons` is set as a property only, not as an attribute.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders a Web Awesome button group with `ha-button` children.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                          | Reason                                                 | By             |
| ---------- | --------------------------------- | ------------------------------------------------------ | -------------- |
| 2026-12-05 | JSDoc corrected to match the code | Mismatch fixed in the JSDoc: `integration.1` rewritten | matthiasdebaat |
