---
component: Automation row event chip
element: ha-automation-row-event-chip
code:
  - src/components/automation/ha-automation-row-event-chip.ts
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

# Automation row event chip

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A small pill that appears on an automation row to show an event.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **pill**: the slotted text, in a coloured pill.
2. **info icon**: only when interactive, after the text.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Variant: `info` (default), `warning`, `success`, `danger`, `neutral`.
- `variant.2` Interactive: the pill is a button with an info icon.

**States** `[review]`

- `state.1` Shown and hidden: it fades in when shown and fades out when hidden. Nothing renders while hidden.
- `state.2` Hover: only the interactive pill changes its fill on hover.
- `state.3` Focus: the interactive pill shows the focus ring when focused with the keyboard.

**Behaviour** `[review]`

- `behaviour.1` A public `highlight()` method plays a head shake animation once while the chip is shown.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The interactive pill is a native button, so its name comes from the slotted text.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that uses `wa-animation`, `ha-fade-in` and `ha-fade-out`. It maps the variant to its own internal colour variables.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
