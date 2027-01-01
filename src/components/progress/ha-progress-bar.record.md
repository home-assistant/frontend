---
component: Progress bar
element: ha-progress-bar
code:
  - src/components/progress/ha-progress-bar.ts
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

# Progress bar

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome progress bar, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **track**: the full bar.
2. **indicator**: the filled part.
3. **highlight**: optional image at the tip of the indicator.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Determinate: the indicator shows the value.
- `state.2` Indeterminate: the indicator moves back and forth, and the highlight image is hidden.
- `state.3` Loading: a highlight sweeps across the indicator. It doesn't show while indeterminate.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The indicator can be a solid colour or any background, like a gradient.

**Accessibility** `[review]`

- `accessibility.1` The progress bar role and value come from Web Awesome.
- `accessibility.2` The loading highlight keeps moving when reduced motion is requested.

**Integration** `[review]`

- `integration.1` The track height can be set with a custom property.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome `ProgressBar`, maps its variables to Home Assistant tokens and adds the loading and highlight layers.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                          | Reason                                                 | By             |
| ---------- | --------------------------------- | ------------------------------------------------------ | -------------- |
| 2026-12-05 | JSDoc corrected to match the code | Mismatch fixed in the JSDoc: `integration.1` rewritten | matthiasdebaat |
