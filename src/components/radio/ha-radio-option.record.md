---
component: Radio option
element: ha-radio-option
code:
  - src/components/radio/ha-radio-option.ts
figma: "[open]"
related:
  - src/components/radio/ha-radio-group.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Radio option

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome radio, from the Home Assistant fork `@home-assistant/webawesome`. Meant as a child of `ha-radio-group`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **control**: the circle that shows the checked state.
2. **checked icon**: the dot inside the circle.
3. **label**: the option text.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Appearance: `default` and `button`, from Web Awesome.

**States** `[review]`

- `state.1` Checked: the circle gets the checked background and the active colour on its border and dot.
- `state.2` Hover, when not checked or disabled: the border and background change.
- `state.3` Disabled: the label shows a not-allowed cursor.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Mismatch: the control background is set to `var(--ha-radio-option-background-color, var(--wa-form-control-background-color))` on the same property it reads, which is a cycle, so without the Home Assistant property the value is invalid instead of falling back.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome `Radio` and maps its variables to Home Assistant tokens.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
