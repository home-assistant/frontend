---
component: Area controls picker
element: ha-area-controls-picker
code:
  - src/components/ha-area-controls-picker.ts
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

# Area controls picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders `ha-generic-picker` with the controls and entities of one area.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **control types section**: kinds of controls in the area, like lights, fans, switches and cover types, each with a domain icon.
2. **entities section**: the entities behind those controls, with state icon, name, context and entity ID.

### Statements

**Function** `[review]`

- `function.1` Picks one control type or one entity in an area.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Only control types that have entities in the area are listed.
- `behaviour.2` The current value and excluded values are left out of the list.
- `behaviour.3` Search works on each section on its own.

**Content** `[review]`

- `content.1` The entity ID is shown in the code font.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Uses the dashboard translations for the area controls feature.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker` with `ha-combo-box-item` rows. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
