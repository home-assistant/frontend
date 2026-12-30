---
component: Label
element: ha-label
code:
  - src/components/ha-label.ts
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

# Label

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A pill that shows a label with an optional icon and colour.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **background**: a layer inside the border with the label colour.
2. **icon**: optional slot before the text.
3. **text**: the default slot.
4. **tooltip**: an `ha-tooltip` with the description.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Default and dense.
- `variant.2` With the `text-ellipsis` class, the text is cut off with an ellipsis instead of growing the label.

**States** `[review]`

- `state.1` With a colour, the background takes the colour and the text and icon get a contrasting colour. Without a colour, the background is a neutral tint.
- `state.2` The tooltip only shows when there is a description.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The text doesn't wrap.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Mismatch: setting the colour replaces the host's whole inline style, so any inline style a caller sets is lost.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with its own layout and an `ha-tooltip`. The file also exports a helper that builds the colour styles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                   | Reason                                                                                                                                 | By           |
| ------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The background layer has a slightly smaller radius than the label                          | It sits inside the border, and the outer radius would leave see-through gaps at the corners                                            | code comment |
| 2026-12-24    | With a colour, the text turns white once white reaches 4:1, even when black contrasts more | White reads better on mid-tones such as purple and blue-grey. It stays below WCAG AA's 4.5:1 there, a trade-off chosen for labels only | #57191       |
