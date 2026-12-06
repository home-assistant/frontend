---
component: Selector selector
element: ha-selector-selector
code:
  - src/components/ha-selector/ha-selector-selector.ts
figma: "[open]"
related:
  - src/components/ha-form/ha-form.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Selector selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-form` to configure a selector.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: a paragraph at the top, empty when there is no label.
2. **type**: a dropdown of selector types and a manual option.
3. **options**: the fields for the chosen type, in an expandable section when there is more than one.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The type list offers a subset of selector types.
- `behaviour.2` Manual switches to a YAML object editor for the whole selector.
- `behaviour.3` Changing type starts from that type's defaults.
- `behaviour.4` An older duration selector that allows negatives shows as the signed mode.
- `behaviour.5` It doesn't update when only `hass` changes.

**Content** `[review]`

- `content.1` Type names, field labels and values are localised, else the key shows.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `selector` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with a fixed schema per selector type that renders `ha-form`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                   | Reason                                                | By           |
| ------------- | ---------------------------------------------------------- | ----------------------------------------------------- | ------------ |
| before record | A change without a type or with an empty value is rejected | The cause isn't known, but such a value can't be used | code comment |
