---
component: Currency picker
element: ha-currency-picker
code:
  - src/components/ha-currency-picker.ts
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

# Currency picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Picks a currency from a built-in list.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Options are sorted by name. Search matches the name and the currency code.

**Content** `[review]`

- `content.1` Each option shows the localised currency name and its symbol, with the code as secondary text.
- `content.2` The label, empty text and no-match text fall back to hard-coded English when the translation is missing. This is on purpose, see the decision log.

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

A `LitElement` that renders `ha-generic-picker` without a clear button. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                   | Reason                                                                                                                                                                                                                          | By          |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten |
