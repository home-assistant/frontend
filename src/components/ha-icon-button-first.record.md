---
component: First icon button
element: ha-icon-button-first
code:
  - src/components/ha-icon-button-first.ts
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

# First icon button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-icon-button`. Shows a double chevron to the first item, following the layout direction, and can be a link.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` The double chevron points left, or right in a right-to-left layout. The direction is read once, when the element is created.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The label defaults to the localised word for first.
- `content.2` When the translation is empty, the label falls back to the English text "First". This is on purpose, see the decision log.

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

A `LitElement` that renders `ha-icon-button` with a direction-aware path and passes the link properties.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                   | Reason                                                                                                                                                                                                                          | By          |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten |
