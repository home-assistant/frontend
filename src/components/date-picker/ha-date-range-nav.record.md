---
component: Date range nav
element: ha-date-range-nav
code:
  - src/components/date-picker/ha-date-range-nav.ts
figma: "[open]"
related:
  - src/components/date-picker/ha-date-range-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Date range nav

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-date-range-picker`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **previous button**: steps the range back.
2. **range chip**: an `ha-assist-chip` with a calendar icon and the range. Opens the picker.
3. **next button**: steps the range forward.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` One pill: previous button, range chip and next button, with the chip's borders as dividers.

**States** `[review]`

- `state.1` Disabled: all three controls are disabled.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used on the history, logbook and action history pages.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `HaDateRangePicker`, replaces the field and adds styles.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                  | Reason                                 | By           |
| ------------- | ----------------------------------------- | -------------------------------------- | ------------ |
| before record | The range chip's borders are the dividers | So the three controls read as one pill | code comment |
