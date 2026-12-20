---
component: Search input
element: ha-input-search
code:
  - src/components/input/ha-input-search.ts
figma: "[open]"
related:
  - src/components/input/ha-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Search input

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-input`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **search icon**: a magnifier icon in the start slot.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Outlined without a label has its own height and corner radius, which the theme can set.

**States** `[review]`

- `state.1` The clear button is on by default.

**Behaviour** `[review]`

- `behaviour.1` Autocomplete is off unless set.
- `behaviour.2` Mismatch: the placeholder is meant to update when translations arrive, but it checks for a change to `_i18n`, while the parent's property is `i18n`.

**Content** `[review]`

- `content.1` Without a label or placeholder, the placeholder is the localised "Search".
- `content.2` The placeholder falls back to the English "Search" when no translations are available. This is on purpose, see the decision log.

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

- Extends `HaInput`, sets defaults in the constructor and adds the icon and styles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                   | Reason                                                                                                                                                                                                                          | By          |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten |
