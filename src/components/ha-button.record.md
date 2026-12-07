---
component: Button
element: ha-button
code:
  - src/components/ha-button.ts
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

# Button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome button, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **base**: the button surface.
2. **start**: optional content before the label, usually an icon.
3. **label**: the text.
4. **end**: optional content after the label, usually an icon.
5. **caret**: optional arrow that shows the button opens a menu.
6. **spinner**: shown while loading.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Size: `xs`, `s`, `m` (default), `l`.
- `variant.2` Variant: `brand` (default), `neutral`, `success`, `warning`, `danger`.
- `variant.3` Appearance: `accent` (default, from Web Awesome), `filled`, `outlined`, `plain`.
- `variant.4` Mismatch: the JSDoc lists size `xl`, but the code has no style for it.
- `variant.5` Mismatch: the JSDoc says "primary" is the default variant. The code uses `brand`.
- `variant.6` Mismatch: Web Awesome also accepts the appearance `filled-outlined`. This file has no style for it, and its `Appearance` type leaves it out.

**States** `[review]`

- `state.1` Disabled: no interaction. Each appearance uses the disabled tokens.
- `state.2` Loading: shows the spinner and ignores clicks.
- `state.3` Pressed: with `aria-pressed` the button is a toggle button.
- `state.4` Hover is only shown on devices that support hover, and not while disabled or loading.
- `state.5` Active (held down): the fill changes to the variant's active token.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The label can wrap to more lines.
- `content.2` In an `xs` button, icons in the start and end slots are smaller than the default icon size.

**Accessibility** `[review]`

- `accessibility.1` `aria-pressed` is set on the inner `<button>`, not only on the host.
- `accessibility.2` Mismatch: the JSDoc says the caret is an `<sl-icon>`. Web Awesome renders a `<wa-icon>`.

**Integration** `[review]`

- `integration.1` Mismatch: the code reads custom properties that the JSDoc doesn't list: `--ha-button-box-shadow`, `--ha-button-label-overflow` and the older `--button-height`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome button and maps its variables to Home Assistant tokens for size, padding, radius, font and the fill colours of each variant.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                    | Reason                                                                                             | By           |
| ------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------ |
| before record | Icons in an `xs` button are smaller than the default icon size              | A default-size icon would fill the whole button                                                    | code comment |
| before record | `aria-pressed` is set on the inner button, on every update while it is used | The inner element gets focus, so it carries the state, and the base class can render a new element | code comment |
