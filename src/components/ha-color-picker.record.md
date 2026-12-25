---
component: Colour picker
element: ha-color-picker
code:
  - src/components/ha-color-picker.ts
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

# Colour picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders `ha-generic-picker` with theme colours.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Picks a theme colour, and optionally "none", "state" or extra options.
- `function.2` A typed value that isn't in the list can be used as a custom colour.

**Variants**

`[open]`

**States** `[review]`

- `state.1` With a default colour and no value, the default shows and the clear icon is hidden.
- `state.2` The default option is marked as default.

**Behaviour** `[review]`

- `behaviour.1` Picking the default colour clears the value.
- `behaviour.2` A current value that isn't in the list is added to it.

**Content** `[review]`

- `content.1` `[open]` Each colour shows a rounded-square colour swatch, in the field and in the list, the same as in the label picker and in object selector items. Extra options can show an icon or their own colour.
- `content.2` The labels fall back to English, like "Custom color", "Default", "None" and "State", when localisation isn't available. This is on purpose, see the decision log.

**Accessibility**

`[open]`

- `accessibility.1` The colour swatch is hidden from assistive technology, because the field and each list row already name the colour.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker` with `ha-combo-box-item` rows. The colour swatch comes from `renderColorBadge` in `src/common/color/render-color-badge.ts`, shared with the label picker, the labels table and the object selector. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                                                                                   | Reason                                                                                                                                                                                                                          | By                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose                                                                 | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten                                                               |
| 2026-12-24 | Show the same rounded-square colour swatch as the label picker and object selector items. Proposal, `content.1` still open | The same colour showed as a circle in the colour picker and as a rounded square in the label picker and object selector items                                                                                                   | [proposal, #57259](https://github.com/home-assistant/frontend/pull/57259) |
