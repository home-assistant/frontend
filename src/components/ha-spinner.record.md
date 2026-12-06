---
component: Spinner
element: ha-spinner
code:
  - src/components/ha-spinner.ts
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

# Spinner

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `HacSpinner` from the in-repo package `@home-assistant/components` (`packages/components/src/components/spinner/`).

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **spinner**: the circle.
2. **track**: the full ring behind the arc.
3. **indicator**: the moving arc.

### Statements

**Function** `[review]`

- `function.1` Shows that a task of unknown length is in progress.

**Variants** `[review]`

- `variant.1` Size: `tiny`, `small`, `medium`, `large`. Without a size it matches `medium`.

**States** `[review]`

- `state.1` With reduced motion, the spinner doesn't animate.
- `state.2` In forced colours mode, the track and arc use system colours, so they stay apart.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Exposed as an indeterminate progress bar.
- `accessibility.2` The accessible name is the accessible label, or the translated "Loading" when it isn't set.
- `accessibility.3` `aria-hidden` on the host is passed on to the progress bar.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HacSpinner` and only replaces the default name with the translated `ui.common.loading`.
- Theme-facing custom properties are public API. The older spinner variables still work for now.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                         | Reason                                                                                     | By           |
| ------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------ |
| before record | `aria-hidden` is passed on to the progress bar (`hac-spinner.ts`)                | In Chromium, `aria-hidden` on the host alone doesn't keep the label out of a parent's name | code comment |
| before record | The older spinner and theme variables are read as fallbacks (`hac-spinner.ts`)   | So existing themes and callers keep working                                                | code comment |
| before record | The variables inherited from `wa-spinner` are set on the host (`hac-spinner.ts`) | A rule on the element still overrides them, but a value from an ancestor doesn't leak in   | code comment |
| before record | System colours for track and arc in forced colours mode (`hac-spinner.ts`)       | To keep the track and the arc apart                                                        | code comment |
| before record | The `base` part is kept next to `spinner` (`hac-spinner.ts`)                     | For styles written for the old `ha-spinner`. Temporary                                     | code comment |
