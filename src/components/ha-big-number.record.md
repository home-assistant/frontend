---
component: Big number
element: ha-big-number
code:
  - src/components/ha-big-number.ts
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

# Big number

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that shows a large number with smaller decimals and unit.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **integer**: the whole part in large text.
2. **decimals**: the decimal part in smaller text.
3. **unit**: the unit in smaller text.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Unit position: `top` (default), stacked above the decimals, or `bottom`, next to them.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The number is formatted with the user's locale and the given format options.
- `content.2` The value is always laid out left to right.

**Accessibility** `[review]`

- `accessibility.1` The visible number is hidden from assistive technology. A visually hidden text gives the value and unit.
- `accessibility.2` Mismatch: the hidden text uses the raw value, not the formatted number, so it can differ from what is shown.
- `accessibility.3` Mismatch: the whole and decimal parts are split at the first `.` or `,`. A number with a grouping separator, like `1.234,5`, is split in the wrong place.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own layout. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
