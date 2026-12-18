---
component: Card
element: ha-card
code:
  - src/components/ha-card.ts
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

# Card

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` with card surface styles and a default slot.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **surface**: the host, with card background, border, corners and shadow.
2. **header**: optional title.
3. **content**: slotted elements with the `card-content` class get padding.
4. **actions**: slotted elements with the `card-actions` class get a top divider.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Default: border, no shadow.
- `variant.2` Raised: no border, with a shadow.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` A slotted `card-header` gets the same style as the built-in header.
- `content.2` A content block after a header or another content block loses its top padding.

**Accessibility** `[review]`

- `accessibility.1` The header is always an `h1`.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with a slot and styles for the slotted header, content and actions classes.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
