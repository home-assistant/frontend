---
component: Bar
element: ha-bar
code:
  - src/components/ha-bar.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Bar

## 1. Requirements

### Purpose

`[review]`

A bar shows a level against a known maximum, as a filled share of a horizontal track. It reads well in settings rows and lists, next to the number it stands for.

### Scope

`[review]`

A `LitElement` that draws a horizontal bar in SVG.

### Out of scope

`[review]`

- Showing that something is loading, without a known percentage.

### Anatomy

`[review]`

1. **track**: the full-width background, which stands for the whole range.
2. **fill**: the part of the track that stands for the value, from the start of the track.

### Statements

**Function** `[review]`

- `function.1` Shows a value between a minimum and a maximum as a filled bar.

**Variants** `[review]`

- `variant.1` The bar has no variants of its own.

**States** `[review]`

- `state.1` The bar is not interactive. It has no hover, focus, pressed or disabled state.

**Behaviour** `[review]`

- `behaviour.1` Values outside the range are clamped to it.
- `behaviour.2` The fill is the value as a share of the range from the minimum to the maximum, rounded to one decimal.
- `behaviour.3` The bar takes the full width of its container.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` No role and no value are exposed to assistive technology.
- `accessibility.2` The bar doesn't take focus and has no keyboard interaction.
- `accessibility.3` The value next to the bar is the only way for screen reader users to know the level.
- `accessibility.4` Colour alone doesn't tell anyone that a value is in the warning or critical range. The number next to the bar does.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders an SVG with two rectangles.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A level against a known maximum, like the CPU or memory usage of an app.
- How full something is, like a disk.

**Use something else**

- Showing that something is loading, without a known percentage: a spinner (`src/components/ha-spinner.record.md`).
- A sensor value on a dashboard: a gauge (`src/components/ha-gauge.record.md`).

**Guidelines**

- Always put the value next to the bar, like **42 %**, or a sentence like **12 GB used of 64 GB**. A bar on its own is imprecise.
- To show warning and critical levels, change the colour of the fill when the value crosses a threshold, so problems stand out: the success colour below the first threshold, the warning colour past it, and the error colour past a second one.
- Pick thresholds that fit the data.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                   | By                |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [Bar](https://contributors.home-assistant.io/design/components/bar/), contributors site commit `270b5a8` | contributors site |
