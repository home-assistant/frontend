---
component: Label badge
element: ha-label-badge
code:
  - src/components/ha-label-badge.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Label badge

## 1. Requirements

### Purpose

`[review]`

The label badge is the older, round badge style: a value in a circle, a short label on its bottom edge and a description below it. It only powers the state badge element of the picture elements card.

### Scope

`[review]`

Built on `LitElement`. A round badge with a value, a small label on its edge and an optional description below.

### Out of scope

`[review]`

- Badges on a dashboard. Those use the badge, which has the current dashboard style.

### Anatomy

`[review]`

1. **circle**: the round container with a coloured border and the value slot. Can show a background image.
2. **label**: optional, a coloured pill on the bottom edge of the circle, in upper case.
3. **description**: optional text below the badge.
4. **value**: the content of the circle, text or an icon.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` The label badge is static: it has no hover, focus, pressed or disabled state.

**Behaviour** `[review]`

- `behaviour.1` The border and label colour change with a transition.

**Content** `[review]`

- `content.1` The value is cut off with an ellipsis when it doesn't fit.
- `content.2` The label is upper case by default. A label longer than five characters gets smaller text.
- `content.3` Only a single word of the description that is too long to fit is cut off with an ellipsis.
- `content.4` A label wider than the circle is cut off with an ellipsis.
- `content.5` A description of several words wraps onto more lines.

**Accessibility** `[review]`

- `accessibility.1` The label badge can't be focused and has no keyboard interaction.
- `accessibility.2` A screen reader reads the value, the label and the description as plain text.
- `accessibility.3` The label looks upper case, but is read as written.
- `accessibility.4` An icon as the value is skipped by screen readers.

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

`[review]`

**When to use**

- Work on the state badge element of the picture elements card.

**Use something else**

- Badges on a dashboard: a badge (`src/components/ha-badge.record.md`), which has the current dashboard style.

**Guidelines**

- Keep the value to a few characters. A long value is cut off.
- Use a short description. A long name doesn't fit below the badge.

## 5. Decision log

| Date          | Decision                                                                     | Reason                                                                                                                   | By                        |
| ------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| before record | The label is wider than the circle by the border width                       | So it is as wide as the circle and its border                                                                            | code comment              |
| before record | Label text gets more padding at the top                                      | Mostly capital letters have few descenders, so this centres the text vertically                                          | code comment              |
| before record | Migrated from the contributors site                                          | [Label badge](https://contributors.home-assistant.io/design/components/label-badge/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | A long description wraps, and only a single word that is too long is cut off | Design review of #56520: the code is the source of truth                                                                 | Matthias (matthiasdebaat) |
