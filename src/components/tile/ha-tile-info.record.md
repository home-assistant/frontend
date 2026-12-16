---
component: Tile info
element: ha-tile-info
code:
  - src/components/tile/ha-tile-info.ts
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

# Tile info

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The primary and secondary text of a tile.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **primary**: the main text, or slotted content. Exposed as a CSS part.
2. **secondary**: the second line, or slotted content.
3. **skeleton**: a placeholder in place of the secondary text while it loads.

### Statements

**Function** `[review]`

- `function.1` Shows a tile's main text and a second line.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Secondary loading: a skeleton shows in place of the secondary text.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Both lines are cut off with an ellipsis on one line. The primary part can be styled to use another truncation, such as a multi line clamp.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Inside a tile container with a fixed info height, the gap and minimum heights follow the container. The area card sets the primary line height for wrapped text.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with its own layout, using `ha-skeleton-text`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                                    | Reason                           | By           |
| ------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------ |
| before record | Each style value reads the public variable first, then the value a fixed height cell sets, then the default | So a theme override always wins. | code comment |
