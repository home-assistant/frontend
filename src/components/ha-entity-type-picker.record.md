---
component: Entity type picker
element: ha-entity-type-picker
code:
  - src/components/ha-entity-type-picker.ts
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

# Entity type picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`, with `ha-input-chip`s.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional label above the field.
2. **chips**: the selected types, each with an icon and a remove button.
3. **add button**: opens the picker.
4. **list**: domains with their device classes indented under a tree line.
5. **helper**: optional helper text.

### Statements

**Function** `[review]`

- `function.1` Picks domains and device classes as entity types.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Only types that are in use are offered.
- `behaviour.2` Picking a domain removes its device classes from the value. A picked domain hides its device classes from the list.
- `behaviour.3` While searching, a domain stays above its matching device classes.
- `behaviour.4` Loads the backend title translations.

**Content** `[review]`

- `content.1` Domains are sorted by name. Device class names are localised.
- `content.2` The tree line is mirrored in right-to-left languages.

**Accessibility** `[review]`

- `accessibility.1` The chip set is labelled by the visible label.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker` with chips in its field slot. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                   | Reason                                                                                                                | By           |
| ------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | A device class is offered even when it is the only one of its domain today | A section keeps following its types                                                                                   | code comment |
| before record | The last device class of a domain is flagged                               | So its tree line ends there                                                                                           | code comment |
| before record | The search keeps the domain above its matching device classes              | So the tree stays readable while searching. Items the search adds, like the no-match placeholder, stay after the list | code comment |
