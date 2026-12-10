---
component: Entity content picker
element: ha-entity-content-picker
code:
  - src/components/entity/ha-entity-content-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
  - src/components/chips/ha-input-chip.record.md
  - src/components/chips/ha-chip-set.record.md
  - src/components/entity/ha-entity-content.record.md
  - src/components/entity/ha-entity-name-picker.record.md
  - src/components/entity/ha-entity-state-content-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity content picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Builds one line of text about an entity from an ordered list of parts: names, the state, attributes and custom text.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text at the top.
2. **field**: an `ha-generic-picker` whose field shows the parts as input chips.
3. **text input**: an input shaped like a chip, with a confirm button, shown while a custom text is typed.
4. **add button**: opens the list to add a part.
5. **restore button**: an icon button that clears the value back to the default.
6. **helper**: optional helper text below.

### Statements

**Function** `[review]`

- `function.1` Builds a line from an ordered list of parts. A part is a name type, the state or one of its variants, an attribute, or a piece of custom text.
- `function.2` A value that is a single text shows as one custom text part.

**Variants** `[review]`

- `variant.1` Default content: name, state or none. It sets which parts show when no value is set.
- `variant.2` The kinds of parts offered can be limited to some of name, state, attribute and text.

**States** `[review]`

- `state.1` Without a value, the field shows the default parts for the entity.
- `state.2` Parts that don't apply to the entity are struck through.
- `state.3` Name types the entity doesn't have are disabled in the list.
- `state.4` The restore button only shows when a value is set and the field isn't disabled.
- `state.5` While a custom text is typed, the text input replaces its chip, or sits before the add button for a new text.

**Behaviour** `[review]`

- `behaviour.1` The add button opens the list to add a part. Clicking a chip opens the list to replace that part.
- `behaviour.2` Clicking a custom text chip opens the text input in place, with the text selected.
- `behaviour.3` The text input saves on Enter, on the confirm button, and when the user presses or moves focus outside it. Escape cancels. An empty text removes the part.
- `behaviour.4` Names, states and attributes already used are left out of the list. Custom text can be added more than once.
- `behaviour.5` Chips can be dragged to reorder them.
- `behaviour.6` Fields that share a drag group can pass chips to each other. A field refuses a chip of a kind it doesn't offer, and a name, state or attribute it already has.
- `behaviour.7` Removing the last chip moves focus to the add button.
- `behaviour.8` Restore clears the value, so the default parts show.
- `behaviour.9` The list is grouped by kind, with a filter per kind when more than one kind is offered.

**Content** `[review]`

- `content.1` Custom text parts are shown in quotes.
- `content.2` Each option in the list shows what it would render for this entity.
- `content.3` State variants that don't exist for the entity's domain are left out of the list.
- `content.4` Typing in the search offers to add the typed text as custom text.
- `content.5` All labels are localised.

**Accessibility** `[review]`

- `accessibility.1` The chip set is labelled by the label when there is one.
- `accessibility.2` The text input and its confirm button have their own labels.
- `accessibility.3` Parts that don't apply are only shown by the strike through.
- `accessibility.4` The list of parts is named by the label when there is one.

**Integration** `[review]`

- `integration.1` Gets entity state, registries, formatters and localisation from context, not from `hass`.
- `integration.2` The value has the format that `ha-entity-content` displays.

### Ruled out

`[review]`

- A switch between a composed mode and a custom text mode, as in the entity name picker. Custom text is a part like the others, so one field covers both.

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-generic-picker`, `ha-chip-set`, `ha-input-chip`, `ha-sortable`, `ha-button` and `ha-icon-button`.
- Chips are keyed by their content, so a redraw during a drag keeps the dragged chip.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
