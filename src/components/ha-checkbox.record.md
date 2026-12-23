---
component: Checkbox
element: ha-checkbox
code:
  - src/components/ha-checkbox.ts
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

# Checkbox

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome checkbox, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **control**: the square box.
2. **checked icon**: shown when checked.
3. **indeterminate icon**: shown when indeterminate.
4. **label**: the default slot.
5. **hint**: optional text below.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Variant: `brand` (default), `neutral`, `success`, `warning`, `danger`. Sets the checked colour.

**States** `[review]`

- `state.1` Checked and indeterminate: filled with the variant colour.
- `state.2` Hover: border and background change, only when not disabled.
- `state.3` Disabled: the touch area doesn't take pointer events.
- `state.4` Required: a marker after the label.

**Behaviour** `[review]`

- `behaviour.1` The value stays readable when unchecked.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The touch area is larger than the box.

**Integration** `[review]`

- `integration.1` Without its own background colour, the control uses the raised surface colour, like other form controls.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome checkbox, maps its variables to Home Assistant tokens and overrides the value getter.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                  | Reason                                                                                                                    | By             |
| ------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | The value is returned even when unchecked | Web Awesome returns `null` when unchecked to follow form rules, but Home Assistant components expect the configured value | code comment   |
| 2026-12-08    | Invalid CSS fixed                         | The background falls back to the raised surface colour instead of to itself                                               | matthiasdebaat |
