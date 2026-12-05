---
component: Label badge
element: ha-label-badge
code:
  - src/components/ha-label-badge.ts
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

# Label badge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A round badge with a value, a small label on its edge and an optional description below.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **badge**: the circle with the value slot. Can show a background image.
2. **label**: a pill on the bottom edge of the circle.
3. **description**: text below the badge.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The border and label colour change with a transition.

**Content** `[review]`

- `content.1` The value is cut off with an ellipsis when it doesn't fit.
- `content.2` The label is upper case by default. A label longer than five characters gets smaller text.
- `content.3` The description is cut off with an ellipsis.

**Accessibility**

`[open]`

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

| Date          | Decision                                               | Reason                                                                          | By           |
| ------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- | ------------ |
| before record | The label is wider than the circle by the border width | So it is as wide as the circle and its border                                   | code comment |
| before record | Label text gets more padding at the top                | Mostly capital letters have few descenders, so this centres the text vertically | code comment |
