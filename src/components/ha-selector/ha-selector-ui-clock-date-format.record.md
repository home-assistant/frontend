---
component: UI clock date format selector
element: ha-selector-ui_clock_date_format
code:
  - src/components/ha-selector/ha-selector-ui-clock-date-format.ts
figma: "[open]"
related:
  - src/components/ha-select.record.md
  - src/components/ha-clock-date-format-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# UI clock date format selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-select` with date presets, and `ha-clock-date-format-picker` for a custom format.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **preset select**: each preset with an example of today's date, and a custom option.
2. **custom picker**: shown in custom mode, with the helper text.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` The select is clearable when the field is optional.

**Behaviour** `[review]`

- `behaviour.1` A list value means custom mode.
- `behaviour.2` Switching from a preset to custom turns the preset into its parts.
- `behaviour.3` Preset examples use the user's language and time zone.

**Content** `[review]`

- `content.1` The helper text only shows in custom mode.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `ui_clock_date_format` selector type.
- `integration.2` Depends on clock card code in `src/panels/lovelace/cards/` and its dashboard translations.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-select` and, in custom mode, `ha-clock-date-format-picker`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
