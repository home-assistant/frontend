---
component: Heading badge
element: ha-heading-badge
code:
  - src/components/ha-heading-badge.ts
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

# Heading badge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A small inline badge with an icon and text.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: slot before the text.
2. **content**: the default slot.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Type: `text` (default), `button`.

**States** `[review]`

- `state.1` Button: shows a pointer cursor.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The text doesn't wrap.

**Accessibility** `[review]`

- `accessibility.1` Button: gets the button role and is focusable.
- `accessibility.2` Mismatch: the button type has no Enter or Space handling, so it can't be activated with the keyboard unless the caller adds it.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with slots and its own layout.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
