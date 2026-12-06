---
component: Slider
element: ha-slider
code:
  - src/components/ha-slider.ts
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

# Slider

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome slider, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Size: `s` (default), `m`. Changes the thumb size.

**States** `[review]`

- `state.1` Focus: the thumb shows the focus ring when focused with the keyboard and not disabled.

**Behaviour** `[review]`

- `behaviour.1` The tooltip with the value is on by default.
- `behaviour.2` Takes its direction from the main window's document, so it follows right-to-left languages.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The touch target of the track and thumb is larger than what is drawn.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome slider and maps its variables to Home Assistant tokens for the track, thumb, indicator and tooltip.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
