---
component: UI condition selector
element: ha-selector-ui_condition
code:
  - src/components/ha-selector/ha-selector-ui-condition.ts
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

# UI condition selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders the dashboard visibility condition editor `ha-card-conditions-editor`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the editor.
2. **editor**: the `ha-card-conditions-editor`.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled is passed to the editor.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The label is a plain `<label>` and isn't linked to the editor.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `ui_condition` selector type.
- `integration.2` Depends on dashboard code in `src/panels/lovelace/editor/conditions/`.
- `integration.3` Loads the dashboard translations on first render.
- `integration.4` Takes no `hass` object. The conditions editor reads what it needs from context, so it only works inside the app's context providers.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-card-conditions-editor` from `src/panels/lovelace/`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                    | Reason                                                                                                                  | By           |
| ------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Dashboard translations load on first render | The editor's labels come from those translations, which only load with a dashboard, and this selector can show anywhere | code comment |
