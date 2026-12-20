---
component: State class picker
element: ha-state-class-picker
code:
  - src/components/ha-state-class-picker.ts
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

# State class picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`. Picks one or more sensor state classes.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **chips**: the picked state classes, in multiple mode. Each chip can be removed.
2. **picker**: an `ha-generic-picker`. In multiple mode it shows an add button.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single (default): a picker with a label.
- `variant.2` Multiple: picked values show as chips above an add button, and picked values are left out of the list.

**States** `[review]`

- `state.1` Disabled is passed to the picker and the chips.
- `state.2` Required: in multiple mode it only counts as required while nothing is picked.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Option names are translated from the sensor backend translations, which it loads itself.
- `content.2` The options can be limited to a given set of state classes.
- `content.3` The no-match text falls back to an English string when no localisation context is available. This is on purpose, see the decision log.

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

A `LitElement` that renders `ha-generic-picker`, with `ha-chip-set` and `ha-input-chip` in multiple mode. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                   | Reason                                                                                                                                                                                                                          | By          |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten |
