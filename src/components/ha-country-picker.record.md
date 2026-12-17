---
component: Country picker
element: ha-country-picker
code:
  - src/components/ha-country-picker.ts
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

# Country picker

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

- `function.1` Picks a country, from a built-in list or a given list of country codes.

**Variants** `[review]`

- `variant.1` No sort: keeps the given order instead of sorting by name.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Search matches the localised name, the country code and the English name.
- `behaviour.2` Mismatch: when required, not disabled and empty, the field shows the first country, but no change event is fired, so the value stays empty.

**Content** `[review]`

- `content.1` Country names come from the browser in the user's language.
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
