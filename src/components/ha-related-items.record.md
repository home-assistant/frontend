---
component: Related items
element: ha-related-items
code:
  - src/components/ha-related-items.ts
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

# Related items

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Lists the items related to an entity, device, area or other item, in groups.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **groups**: one `ha-grouped-list` per kind of item, with a localised header.
2. **rows**: `ha-list-item-button` rows with an icon, the name and a chevron.

### Statements

**Function** `[review]`

- `function.1` Shows related entities, devices, integrations, areas, groups, scenes, automations, scripts and blueprints, in that order.
- `function.2` Entity rows fire `hass-more-info`. Other rows link to their settings page.
- `function.3` Kinds of items can be excluded.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Empty: the component hides itself when nothing is related or everything is excluded.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Entities are sorted by name in the user's language.
- `content.2` Integrations show their brand icon, dark when the theme is dark.
- `content.3` Areas show their picture, their icon or a default icon.
- `content.4` All blueprint rows link to the blueprint list.

**Accessibility** `[review]`

- `accessibility.1` Brand icons have an empty alt text.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that fetches related items through search, and reads states, devices and areas from context.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                    | Reason                                                     | By           |
| ------------- | ----------------------------------------------------------- | ---------------------------------------------------------- | ------------ |
| before record | The brands access token is read from context but never used | It only makes the brand icons render again when it changes | code comment |
