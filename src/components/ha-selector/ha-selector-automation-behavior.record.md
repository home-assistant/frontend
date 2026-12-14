---
component: Automation behaviour selector
element: ha-selector-automation_behavior
code:
  - src/components/ha-selector/ha-selector-automation-behavior.ts
figma: "[open]"
related:
  - src/components/ha-select-box.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Automation behaviour selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-select-box` with a fixed set of options.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **options**: one box per behaviour, with label and description.
2. **image**: trigger mode only, stacked above the text.
3. **helper**: optional helper text below.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Mode: `trigger` (default) with each, first and all; `condition` with any and all.

**States** `[review]`

- `state.1` Disabled is passed to the select box, and changes are ignored while disabled.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Labels and descriptions come from the selector's translation key when there is one, else from the frontend translations, else the option value.
- `content.2` Trigger options use a separate image for the dark theme.
- `content.3` It doesn't render the label it receives.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `automation_behavior` selector type.
- `integration.2` Images load from `/static/images/form/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that builds the options and renders `ha-select-box` in one column. It sets the select box image size.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
