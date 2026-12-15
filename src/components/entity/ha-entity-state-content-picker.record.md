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
  - src/components/ha-button.record.md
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
3. **add button**: a small filled button at the end that opens the list, the same as in the entity name picker.
4. **helper**: optional helper text below.

### Statements

**Function** `[review]`

- `function.1` Picks one or more items: state, last changed, last updated, special content for the entity's domain and the entity's attributes.
- `function.2` Name and context items, such as device, area and floor name, are only offered when the caller allows them.
- `function.3` A search that matches no item can be added as a custom attribute.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: the add button is hidden and chips can't be moved.
- `state.2` Items with no known label are struck through. This includes custom attributes the entity doesn't have.

**Behaviour** `[review]`

- `behaviour.1` Clicking a chip opens the list to replace that item.
- `behaviour.2` Items already picked are left out of the list.
- `behaviour.3` Chips can be dragged to reorder them.
- `behaviour.4` Technical attributes, such as icons, limits and supported features, are left out of the list.
- `behaviour.5` Removing the last chip moves focus to the add button.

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

- A `LitElement` that renders `ha-generic-picker`, `ha-chip-set`, `ha-input-chip`, `ha-button` and `ha-sortable`.
- The field's underline animates its height and colour.
- When disabled, the underline uses the disabled line colour, like `ha-clock-date-format-picker`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                            | Reason                                                                                                                      | By             |
| ------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | The no items placeholder is removed while searching | Custom values are allowed, so a search always has a result.                                                                 | code comment   |
| 2026-12-08    | Invalid CSS fixed                                   | `transform` changed to `transition`. The underline uses the same transition token as `ha-input`, and follows reduced motion | matthiasdebaat |
| 2026-12-15    | Style that never applied fixed                      | `disabled` is now reflected, so the disabled underline style applies                                                        | matthiasdebaat |
