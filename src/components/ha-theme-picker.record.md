---
component: Theme picker
element: ha-theme-picker
code:
  - src/components/ha-theme-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Theme picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`. Picks one of the installed themes.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Include default: adds the Home Assistant default theme to the list.

**States** `[review]`

- `state.1` Empty: shows a "no theme" placeholder.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Theme names are sorted for the user's language.
- `content.2` The label falls back to the English word "Theme" when no localisation context is available. This is on purpose, see the decision log.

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

A `LitElement` that renders `ha-generic-picker`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                   | Reason                                                                                                                                                                                                                          | By          |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten |
