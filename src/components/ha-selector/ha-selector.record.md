---
component: Selector
element: ha-selector
code:
  - src/components/ha-selector/ha-selector.ts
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

# Selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The dispatcher: it loads and renders the `ha-selector-<type>` element for the selector it gets.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **selector element**: one `ha-selector-<type>` element for the selector type.

### Statements

**Function** `[review]`

- `function.1` Renders the right selector element for a selector config.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Required by default.

**Behaviour** `[review]`

- `behaviour.1` The type is the first key of the selector config. Its element loads on demand when the selector changes.
- `behaviour.2` The older `ui-action` and `ui-color` keys map to `ui_action` and `ui_color`.
- `behaviour.3` Older entity and device selector configs are converted before they are passed on.
- `behaviour.4` All common inputs are passed to the selector element.
- `behaviour.5` Validity comes from the selector element when it has a check. Otherwise a required field is valid only with a value.
- `behaviour.6` Focus is passed to the selector element.
- `behaviour.7` Focus that reaches the selector from outside, such as a form focusing its first field, is passed on to the selector element.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used by forms and by selectors that nest other selectors, such as `ha-selector-choose` and `ha-selector-numeric_threshold`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with a map from selector type to a lazy import. It renders the element with a dynamic element directive. Its shadow root delegates focus. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
