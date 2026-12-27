---
component: Time format picker
element: ha-time-format-picker
code:
  - src/components/ha-time-format-picker.ts
figma: "[open]"
related:
  - src/components/ha-select.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Time format picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on two `ha-select`s. Picks how a timestamp is shown.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **format**: the timestamp format, with auto as the first option.
2. **style**: short or long, only shown once a format is set.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Picking auto for the format clears the value.
- `behaviour.2` Picking auto for the style keeps only the format.
- `behaviour.3` `[open]` With `date-only`, the format list only offers auto, relative and date.

**Content** `[review]`

- `content.1` Format names fall back to the format key when there is no translation.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Its format list and value type come from dashboard code in `src/panels/lovelace/components/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders two `ha-select`s side by side. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
