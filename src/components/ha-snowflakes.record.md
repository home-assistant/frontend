---
component: Snowflakes
element: ha-snowflakes
code:
  - src/components/ha-snowflakes.ts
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

# Snowflakes

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` overlay that draws falling snowflakes over the whole page.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Only renders while the `winter_mode` lab feature of the frontend is enabled.

**Variants** `[review]`

- `variant.1` Narrow: fewer snowflakes are shown.
- `variant.2` Light and dark: the snowflake colour follows the dark mode of the theme.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Each snowflake gets a random position, size, speed, delay and rotation when the feature turns on.
- `behaviour.2` With reduced motion, no snowflakes are shown.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The snowflakes are hidden from assistive technologies and do not take pointer events.

**Integration** `[review]`

- `integration.1` Subscribes to the lab feature over the connection from context, and subscribes again when the connection changes.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own inline SVG and keyframe animation. All snowflakes step on one shared clock, below the refresh rate of the display, to limit how often the page is redrawn. The snowflake colours are hard-coded, not theme tokens. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
