---
component: Label selector
element: ha-selector-label
code:
  - src/components/ha-selector/ha-selector-label.ts
figma: "[open]"
related:
  - src/components/ha-label-picker.record.md
  - src/components/ha-labels-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Label selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-label-picker`, or `ha-labels-picker` for more than one label.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single or multiple, set by the selector.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` An empty value becomes no value when the field isn't required.

**Content** `[review]`

- `content.1` Adding a new label from the picker is turned off.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `label` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that picks the single or multiple label picker. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
