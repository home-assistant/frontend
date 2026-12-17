---
component: Arrow next icon button
element: ha-icon-button-arrow-next
code:
  - src/components/ha-icon-button-arrow-next.ts
figma: "[open]"
related:
  - src/components/ha-icon-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Arrow next icon button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-icon-button`. Shows a next arrow that follows the layout direction.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` The arrow points right, or left in a right-to-left layout. The direction is read once, when the element is created.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The label defaults to the localised word for next.
- `content.2` When the translation is empty, the label falls back to the English text "Next". This is on purpose, see the decision log.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Unlike the other arrow and chevron buttons, it can't be a link.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-icon-button` with a direction-aware path.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                   | Reason                                                                                                                                                                                                                          | By          |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten |
