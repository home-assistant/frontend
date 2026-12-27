---
component: Language picker
element: ha-language-picker
code:
  - src/components/ha-language-picker.ts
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

# Language picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Wraps `ha-generic-picker` with a list of languages.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **picker**: an `ha-generic-picker` with the languages.
2. **button**: optional plain `ha-button` with the language name and a menu arrow, used as the field.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Default: the generic picker field.
- `variant.2` Button style: a plain neutral button that opens the picker.

**States** `[review]`

- `state.1` Required: when there is no value and the picker isn't disabled, the first language is shown as the value.
- `state.2` Disabled is passed to the picker and the button.

**Behaviour** `[review]`

- `behaviour.1` Without a list of languages, it offers the languages the frontend has translations for.
- `behaviour.2` Sorted by name in the user's language, unless sorting is turned off.
- `behaviour.3` Search matches the shown name, the second name and the English name.
- `behaviour.4` The clear icon is hidden.

**Content** `[review]`

- `content.1` With native names, each language shows its own name, and the name in the user's language as the second line when it differs.
- `content.2` The label, empty text and no-match text fall back to hard-coded English when localisation isn't available. This is on purpose, see the decision log.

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

A `LitElement` that renders `ha-generic-picker`. Also exports `getLanguageOptions`, which builds the items.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                   | Reason                                                                                                                                                                                                                          | By           |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Native names fall back to `Intl.DisplayNames`              | This gives the wrong language when `Intl.DisplayNames` is polyfilled, it then uses the user's language                                                                                                                          | code comment |
| 2026-12-16    | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten  |
