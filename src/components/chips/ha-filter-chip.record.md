---
component: Filter chip
element: ha-filter-chip
code:
  - src/components/chips/ha-filter-chip.ts
figma: "[open]"
related:
  - src/components/ha-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Filter chip

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `HaChipBase` in `chips/ha-chip-base.ts`, a base class with no tag and no record. `HaChipBase` extends `ha-button`, see its record. Only what this chip adds to the base is listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **selected icon**: a check mark in place of the leading icon while selected. A slot lets the caller replace it.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Elevated: a small shadow. The style for it lives in the base class.
- `variant.2` No leading icon: hides the leading icon and the check mark.

**States** `[review]`

- `state.1` Selected: a tinted fill, no outline and a check mark. The theme can override the fill and outline.

**Behaviour** `[review]`

- `behaviour.1` A click toggles the selection, then fires a click event from the chip itself.
- `behaviour.2` A listener can cancel that click to undo the change.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The selection is exposed with `aria-pressed` on the inner button.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaChipBase`, which extends `HaButton` but renders its own markup: a container, the main action as a button or link, an optional remove button and icon areas.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                    | Reason                                                                                                                 | By           |
| ------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The click event is sent again from the chip | So listeners see the new selection before they decide whether to cancel it. Pointer and modifier key details are kept. | code comment |
