---
component: Entity name picker
element: ha-entity-name-picker
code:
  - src/components/entity/ha-entity-name-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
  - src/components/chips/ha-input-chip.record.md
  - src/components/chips/ha-chip-set.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity name picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Builds an entity's display name from parts, such as device, entity and area, or from custom text.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text at the top.
2. **mode switch**: an `ha-button-toggle-group` to switch between composed and custom.
3. **parts field**: an `ha-generic-picker` whose field shows the parts as input chips, with an add button.
4. **text field**: an `ha-input` for a custom name, in custom mode.
5. **restore button**: an icon button that clears the value back to the default.
6. **helper**: optional helper text below.

### Statements

**Function** `[review]`

- `function.1` Builds a name from an ordered list of parts. A part is a name type or a piece of custom text.
- `function.2` In custom mode, the name is a single free text.

**Variants** `[review]`

- `variant.1` Mode: composed or custom. Without custom values allowed, only composed shows and the mode switch is hidden.

**States** `[review]`

- `state.1` The mode starts as custom when the value is a single text, else composed.
- `state.2` Parts that don't apply to the entity are struck through.
- `state.3` Name types the entity doesn't have are disabled in the list.
- `state.4` The restore button only shows when a value is set and the field isn't disabled.

**Behaviour** `[review]`

- `behaviour.1` The add button opens the list to add a part. Clicking a chip opens the list to replace that part, filled in with its text when it is custom text.
- `behaviour.2` Name types already used are left out of the list.
- `behaviour.3` Chips can be dragged to reorder them.
- `behaviour.4` Removing the last chip moves focus to the add button.
- `behaviour.5` Restore clears the value, so the default name parts show.

**Content** `[review]`

- `content.1` Custom text parts are shown in quotes.
- `content.2` Each name type in the list shows what it would render for this entity.
- `content.3` In custom mode, the placeholder shows the current name.
- `content.4` All labels are localised.

**Accessibility** `[review]`

- `accessibility.1` The chip set is labelled by the label when there is one.
- `accessibility.2` Parts that don't apply are only shown by the strike through.

**Integration** `[review]`

- `integration.1` Gets entity state, registries, formatters and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-generic-picker`, `ha-chip-set`, `ha-input-chip`, `ha-sortable`, `ha-input` and `ha-button-toggle-group`.
- The field's underline animates its height and colour.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                          | Reason                                                                                                                      | By             |
| ------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | The custom name option is removed while searching | To avoid showing it twice.                                                                                                  | code comment   |
| 2026-12-08    | Invalid CSS fixed                                 | `transform` changed to `transition`. The underline uses the same transition token as `ha-input`, and follows reduced motion | matthiasdebaat |
