---
component: Date range picker calendar
element: date-range-picker
code:
  - src/components/date-picker/date-range-picker.ts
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

# Date range picker calendar

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Internal part of `ha-date-range-picker`, not for direct use. Built on `LitElement` with `MobileAwareMixin`. Holds the calendar, presets and time fields of the date range picker.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **presets**: a list of preset ranges, or a scrolling row of filter chips on mobile.
2. **calendar**: a `calendar-range` from cally, showing one month.
3. **heading**: month and year, with a button that goes to today.
4. **previous and next buttons**: page the calendar.
5. **time fields**: from and to `ha-time-input`, only with the time picker.
6. **footer**: cancel and select buttons.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Time picker: adds from and to time fields.
- `variant.2` Without presets.

**States** `[review]`

- `state.1` Select is disabled until a full range is chosen.

**Behaviour** `[review]`

- `behaviour.1` Choosing a preset fires its range and its index right away.
- `behaviour.2` On devices with hover, the first click starts a range and the second ends it. On touch, one day is already a full range.
- `behaviour.3` Times are applied in the server time zone when the user's settings use it.
- `behaviour.4` When the end isn't after the start, the end moves to the next day.
- `behaviour.5` Invalid times block saving.
- `behaviour.6` Cancel fires a cancel event.

**Content** `[review]`

- `content.1` Labels are localised. Month names and the first day of the week follow the locale.

**Accessibility** `[review]`

- `accessibility.1` The previous and next month buttons are out of the tab order.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `MobileAwareMixin` around cally's `calendar-range`. Styles come from `date-picker/styles.ts`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                      | Reason                                                                                                                  | By           |
| ------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The focused date is never cleared                             | Rendering nothing over it makes cally fall back to the selected range and page the calendar away from where the user is | code comment |
| before record | Without a usable time zone, dates use the browser's time zone | Older browsers lack the Intl support the zoned date needs                                                               | code comment |
