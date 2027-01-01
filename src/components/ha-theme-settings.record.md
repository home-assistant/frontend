---
component: Theme settings
element: ha-theme-settings
code:
  - src/components/ha-theme-settings.ts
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

# Theme settings

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` list of theme settings: theme, light or dark mode and custom colours.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **theme row**: an optional heading, description and `ha-theme-picker`.
2. **mode row**: a radio group for auto, light and dark.
3. **colours row**: colour inputs for the primary and accent colour.
4. **reset**: a button that clears the custom colours.

### Statements

**Function** `[review]`

- `function.1` Edits the theme settings passed in, or the user's own when none are passed.

**Variants** `[review]`

- `variant.1` Narrow: the controls sit under their labels.
- `variant.2` The theme picker can be hidden or disabled.

**States** `[review]`

- `state.1` The mode is disabled when the theme only supports light, only dark or neither, with a note that the theme sets it.
- `state.2` A colour is disabled when the theme sets it, with a note that the theme sets it.
- `state.3` Reset only shows when a custom colour is set that the theme doesn't lock.
- `state.4` The mode and colour rows only show for the default theme or an installed theme.

**Behaviour** `[review]`

- `behaviour.1` Picking another theme clears the custom colours.
- `behaviour.2` The picked primary colour is adjusted for luminance.

**Content** `[review]`

- `content.1` Labels can be passed in.
- `content.2` When labels are not passed in, the row labels, mode options and reset button fall back to hard-coded English text. This is on purpose, see the decision log.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Uses translation keys from the profile panel.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-list-base` rows with `ha-theme-picker`, `ha-radio-group`, `ha-input` and `ha-button`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                | Reason                                                                                                                                                                                                                          | By           |
| ------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | With "use default theme" the mode stays editable                        | The mode then picks the default light or dark theme                                                                                                                                                                             | code comment |
| before record | The mode shows no value for a theme that supports neither mode          | Its colours are fixed, so neither light nor dark is accurate                                                                                                                                                                    | code comment |
| before record | A theme that only sets the palette uses its base step as primary colour | That is the colour such a theme sets                                                                                                                                                                                            | code comment |
| 2026-12-16    | English fallback when a translation is missing, on purpose              | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten  |
