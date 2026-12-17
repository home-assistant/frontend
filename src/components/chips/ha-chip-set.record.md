---
component: Chip set
element: ha-chip-set
code:
  - src/components/chips/ha-chip-set.ts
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

# Chip set

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Groups chips that extend `HaChipBase` and handles keyboard focus between them.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **chips**: the default slot.

### Statements

**Function** `[review]`

- `function.1` Lays out chips in a wrapping row and moves focus between them with the keyboard.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Only one focusable chip is in the tab order at a time: the focused one, or else the first focusable one.
- `behaviour.2` Arrow left and arrow right move focus to the previous or next chip and wrap around. The direction follows right-to-left layouts.
- `behaviour.3` Home and End move focus to the first or last chip.
- `behaviour.4` Moving backwards or pressing End focuses a chip's remove button when it has one.
- `behaviour.5` The tab order updates when chips are added or removed, when focus enters, and when a chip's disabled state changes.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The host gets the `toolbar` role.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that only renders a slot and adds keyboard handling on the host. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
