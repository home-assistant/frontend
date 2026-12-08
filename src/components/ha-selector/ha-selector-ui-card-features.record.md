---
component: UI card features selector
element: ha-selector-ui_card_features
code:
  - src/components/ha-selector/ha-selector-ui-card-features.ts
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

# UI card features selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders the dashboard card features editor `hui-card-features-editor`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: `[open]` optional text above the list.
2. **editor**: the `hui-card-features-editor`, with the list of features and the button to add one.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Removing the last feature sets the value to undefined.
- `behaviour.2` Editing a feature opens the feature editor of the card editor dialog, and saving it there replaces that feature in the value.

**Content** `[review]`

- `content.1` The label is not shown. The form section around the selector carries the title.
- `content.2` `[open]` When the field has a label, it shows above the list, so the selector can be used outside a form section. Replaces `content.1` once decided.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `ui_card_features` selector type.
- `integration.2` Depends on dashboard code in `src/panels/lovelace/editor/config-elements/`.
- `integration.3` The features offered come from the selector context, usually `entity_id` mapped from the form's entity field.
- `integration.4` Only works inside the card editor dialog, which handles the `edit-sub-element` event.
- `integration.5` The `types` option limits the features offered to the listed types.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `hui-card-features-editor` from `src/panels/lovelace/`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
