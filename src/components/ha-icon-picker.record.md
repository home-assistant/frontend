---
component: Icon picker
element: ha-icon-picker
code:
  - src/components/ha-icon-picker.ts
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

# Icon picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`. Picks an icon by name, from Material Design Icons and custom icon sets.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: the picker field with the picked icon, or the placeholder icon.
2. **icon row**: a list row with the icon and its name.
3. **section headings**: suggested and all icons, when there are suggestions.

### Statements

**Function** `[review]`

- `function.1` Lists all Material Design Icons and the icons of custom icon sets. Any typed value is allowed.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled, required and invalid are passed to the generic picker.

**Behaviour** `[review]`

- `behaviour.1` The icon list loads once, the first time a picker is rendered, and is shared by all pickers.
- `behaviour.2` Suggested icons show first, under their own heading. A picked suggestion is kept in view at the end of the list.
- `behaviour.3` A search is split into words. Every word has to match, in any order. For each word, exact name parts rank first, then exact keywords, then names that contain the word, then keywords that contain it.
- `behaviour.4` The value change event doesn't bubble.
- `behaviour.5` The icon whose name is the typed words, in the typed order, comes first in the search results.
- `behaviour.6` Icons that match the typed words in the typed order come before icons that match them in another order.

**Content** `[review]`

- `content.1` Icon names aren't translated. The section headings are localised.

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

A `LitElement` that renders `ha-generic-picker` with its own search function and row renderer.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                     | Reason                                                                                                | By                          |
| ------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | --------------------------- |
| before record | The search function is memoised                              | Filtering can take a big part of a frame                                                              | code comment                |
| before record | The search runs over the full icon list, not the shown items | The shown items also hold the suggestions and their section headings                                  | code comment                |
| 2026-12-15    | Search words match in any order                              | `open door` found nothing while `mdi:door-open` exists                                                | Paul (piitaya)              |
| 2026-12-15    | The icon with the typed name comes first                     | `home outline` listed `mdi:home-outline` 14th                                                         | maartenla, review of #56940 |
| 2026-12-15    | Matches in the typed order come before the others            | Typing a name with spaces listed the icons with that name first before words could match in any order | Paul (piitaya)              |
