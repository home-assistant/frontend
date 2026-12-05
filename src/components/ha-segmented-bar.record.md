---
component: Segmented bar
element: ha-segmented-bar
code:
  - src/components/ha-segmented-bar.ts
figma: "[open]"
related:
  - src/components/ha-tooltip.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Segmented bar

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A bar split into coloured segments, with a heading and a legend.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **heading**: the heading, an optional description and an `extra` slot.
2. **bar**: one segment per value, its width in proportion to the total.
3. **tooltip**: an `ha-tooltip` per segment with its label and share.
4. **legend**: a list of labels with a coloured bullet.

### Statements

**Function** `[review]`

- `function.1` With bar clickable, clicking a segment fires `segment-clicked`.
- `function.2` With clickable, clicking a legend item fires `legend-item-clicked`.

**Variants** `[review]`

- `variant.1` The legend and the tooltips can be hidden.

**States** `[review]`

- `state.1` Hidden segments are left out of the bar and the total. Their legend item is dimmed and struck through.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Segment colours come from the caller.
- `content.2` Mismatch: the share in the tooltip is formatted with a fixed decimal and a percent sign, not in the user's locale.

**Accessibility** `[review]`

- `accessibility.1` Mismatch: clickable segments and legend items are plain elements with a click handler. They have no role, can't take focus and don't react to the keyboard.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that sets segment widths and colours with inline styles.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
