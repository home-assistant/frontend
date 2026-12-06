---
component: Entity state content picker
element: ha-entity-state-content-picker
code:
  - src/components/entity/ha-entity-state-content-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
  - src/components/chips/ha-input-chip.record.md
  - src/components/chips/ha-chip-set.record.md
  - src/components/chips/ha-assist-chip.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity state content picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Picks an ordered list of things to show for an entity's state, such as the state, last changed or an attribute.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the field.
2. **field**: an `ha-generic-picker` whose field shows the picked items as input chips.
3. **add chip**: an assist chip at the end that opens the list.
4. **helper**: optional helper text below.

### Statements

**Function** `[review]`

- `function.1` Picks one or more items: state, last changed, last updated, special content for the entity's domain and the entity's attributes.
- `function.2` Name and context items, such as device, area and floor name, are only offered when the caller allows them.
- `function.3` A search that matches no item can be added as a custom attribute.
- `function.4` `[open]` When enabled by the caller, the existing Add picker offers an Add entity action alongside the main entity's content options. The action opens the existing form dialog to select an entity and an optional attribute. Leaving the attribute empty selects the entity state.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: the add chip is hidden and chips can't be moved.
- `state.2` Items with no known label are struck through. This includes custom attributes the entity doesn't have.

**Behaviour** `[review]`

- `behaviour.1` Clicking a chip opens the list to replace that item.
- `behaviour.2` Items already picked are left out of the list.
- `behaviour.3` Chips can be dragged to reorder them.
- `behaviour.4` Technical attributes, such as icons, limits and supported features, are left out of the main picker and the entity dialog's attribute suggestions.
- `behaviour.5` `[open]` External entity chips show the entity name and selected content. They can be edited in the form dialog, removed, and reordered together with the existing content chips.

**Content** `[review]`

- `content.1` Item labels are localised. Attribute names use their translated names.

**Accessibility** `[review]`

- `accessibility.1` Items with no known label are only shown by the strike through.
- `accessibility.2` Mismatch: the label is a `label` element that isn't linked to the field or the chip set.

**Integration** `[review]`

- `integration.1` Gets entity state, registries, formatters and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-generic-picker`, `ha-chip-set`, `ha-input-chip`, `ha-assist-chip` and `ha-sortable`.
- Mismatch: the field's underline sets `transform` to a list of transitions. It should be `transition`, so the underline doesn't animate.
- Mismatch: the disabled underline is styled with `:host([disabled])`, but `disabled` isn't reflected, so that style only applies when the attribute is set by hand.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                            | Reason                                                      | By           |
| ------------- | --------------------------------------------------- | ----------------------------------------------------------- | ------------ |
| before record | The no items placeholder is removed while searching | Custom values are allowed, so a search always has a result. | code comment |
