---
component: Tile badge
element: ha-tile-badge
code:
  - src/components/tile/ha-tile-badge.ts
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

# Tile badge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A small coloured badge with a slotted icon, shown on a tile icon. Only used by dashboard cards.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows a small icon in a filled badge.

**Variants**

`[open]`

**States** `[review]`

- `state.1` The fill changes with a short transition when its colour changes.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The badge has no role or accessible name. Any meaning comes from the slotted content.

**Integration** `[review]`

- `integration.1` Used by the tile badges in `src/panels/lovelace/cards/tile/badges/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that only renders a slot in a styled box.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
