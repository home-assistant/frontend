---
component: Device class picker
element: ha-device-class-picker
code:
  - src/components/ha-device-class-picker.ts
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

# Device class picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`, with `ha-input-chip`s in multiple mode.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **chips**: the selected device classes, in multiple mode.
2. **picker**: the generic picker, as a field or an add button in multiple mode.

### Statements

**Function** `[review]`

- `function.1` Picks one or more device classes of a domain.

**Variants** `[review]`

- `variant.1` Single (default) or multiple.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` In multiple mode, chosen classes become removable chips and are left out of the list.
- `behaviour.2` With a unit, device classes of that unit come first, then those that accept any unit, then the rest with a reason line.
- `behaviour.3` Loads the backend translations of the domain.

**Content** `[review]`

- `content.1` Device class names are localised.
- `content.2` The no-match text falls back to hard-coded English when translations are not available. This is on purpose, see the decision log.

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

A `LitElement` that renders `ha-generic-picker` and, in multiple mode, `ha-chip-set` with `ha-input-chip`s. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                   | Reason                                                                                                                                                                                                                          | By           |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | With a unit, search leaves out the secondary text          | The reason line names the unit, so searching it would match every unsupported device class                                                                                                                                      | code comment |
| before record | With a unit, the picker does not sort                      | The options are already sorted by fit                                                                                                                                                                                           | code comment |
| 2026-12-16    | English fallback when a translation is missing, on purpose | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten  |
