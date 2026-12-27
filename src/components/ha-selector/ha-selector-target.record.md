---
component: Target selector
element: ha-selector-target
code:
  - src/components/ha-selector/ha-selector-target.ts
figma: "[open]"
related:
  - src/components/ha-target-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Target selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-target-picker`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional, above the picker.
2. **picker**: the target picker, with exclusions allowed.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Device and entity filters from the selector limit what can be picked.
- `behaviour.2` When a filter names an integration, entity sources load first and nothing renders until they arrive. They load again after a reconnect.
- `behaviour.3` The domains a new entity can be created in follow from the selector.
- `behaviour.4` The selector can limit the picker to primary entities.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The label is a plain `<label>` and isn't linked to the picker.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `target` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-target-picker` with memoised filter functions. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                | Reason                                                                                           | By           |
| ------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------ |
| before record | A filter function is always passed, even with no filter | The pickers only hide devices, areas and labels without entities when they get a filter function | code comment |
| before record | Filter functions are memoised on the selector filters   | The picker caches its lists per filter function                                                  | code comment |
