---
component: Date range picker
element: ha-date-range-picker
code:
  - src/components/date-picker/ha-date-range-picker.ts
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

# Date range picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A field that opens `date-range-picker` in a Web Awesome popover, or in a bottom sheet on narrow screens.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: a read only `ha-textarea` with the range, or a calendar icon button in minimal mode.
2. **previous and next buttons**: step the range.
3. **popover**: `wa-popover` anchored to the field, or `ha-bottom-sheet` on narrow screens.
4. **picker**: `date-range-picker` with presets, calendar and optional times.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Minimal: only a calendar icon button.
- `variant.2` Time picker: adds time fields.
- `variant.3` Extended presets: adds this / last week, month, quarter, year and recent hour and day ranges.
- `variant.4` Backdrop: dims the page behind the popover.
- `variant.5` Popover placement.

**States** `[review]`

- `state.1` Disabled: the field doesn't open the picker.
- `state.2` Mismatch: in the default field, the previous and next buttons stay enabled while disabled. `ha-date-range-nav` does disable them.
- `state.3` Mismatch: opening sets the field's focus style, but closing never clears it.

**Behaviour** `[review]`

- `behaviour.1` Clicking the field, or pressing Enter or Space on it, opens the picker. On narrow or short screens it opens in a bottom sheet.
- `behaviour.2` Previous and next shift the range and fire the new value.
- `behaviour.3` Escape doesn't reach parent elements while the picker is open.
- `behaviour.4` The popover is at least as wide as the field.
- `behaviour.5` Fires an event when the picker closes.

**Content** `[review]`

- `content.1` Preset names and the field label are localised. Dates use the short format, with the year only when needed.
- `content.2` In narrow windows the range wraps onto two lines.

**Accessibility** `[review]`

- `accessibility.1` The field's label joins the localised start and end date names.
- `accessibility.2` The popover traps focus.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `wa-popover` from `@home-assistant/webawesome` and `ha-bottom-sheet`. Subclasses replace the field through a protected render method.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                            | Reason                    | By           |
| ------------- | ----------------------------------- | ------------------------- | ------------ |
| before record | The field must carry the id `field` | The popover anchors to it | code comment |
