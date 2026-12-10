---
component: Period selector
element: ha-selector-period
code:
  - src/components/ha-selector/ha-selector-period.ts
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

# Period selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-form` with one period field.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Mismatch: the memoised schema reads `required` but doesn't take it as an input, so a later change to `required` isn't shown.

**Behaviour** `[review]`

- `behaviour.1` The field is a select of the preset periods the selector offers, such as today or last week.
- `behaviour.2` A value that matches no preset shows an object editor instead.
- `behaviour.3` Picking a preset fires its calendar period.

**Content** `[review]`

- `content.1` Preset labels are localised, else the preset key shows.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `period` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that maps the value to a preset key and renders `ha-form`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
