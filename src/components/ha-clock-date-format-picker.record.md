---
component: Clock date format picker
element: ha-clock-date-format-picker
code:
  - src/components/ha-clock-date-format-picker.ts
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

# Clock date format picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders `ha-generic-picker` with a chip list as its field.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above.
2. **chips**: an `ha-input-chip` per date part, in order.
3. **add chip**: an `ha-assist-chip` that opens the picker.
4. **picker**: date parts grouped in sections: day, month, year, weekday and separator.
5. **helper**: optional helper text.

### Statements

**Function** `[review]`

- `function.1` Builds a clock card date format from an ordered list of date parts and separators.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: no add chip, and chips can't be edited, removed or moved.
- `state.2` A chip with an unknown part is marked invalid.

**Behaviour** `[review]`

- `behaviour.1` Clicking a chip opens the picker to replace that part.
- `behaviour.2` Only one part per section can be picked. Separators can be picked many times.
- `behaviour.3` Chips can be reordered by dragging.
- `behaviour.4` An empty list clears the value.

**Content** `[review]`

- `content.1` Each part shows a preview of today's date in the user's language and time zone.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Imports the clock card date helpers from `src/panels/lovelace/`, so this component depends on dashboard code.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker`, `ha-sortable`, `ha-chip-set`, `ha-input-chip` and `ha-assist-chip`. Its field reads the older text field variables.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                              | Reason                                                                    | By           |
| ------------- | ----------------------------------------------------- | ------------------------------------------------------------------------- | ------------ |
| before record | The section of the part being edited stays selectable | The value can have more than one part of a section, for example from YAML | code comment |
