---
component: Marquee text
element: ha-marquee-text
code:
  - src/components/ha-marquee-text.ts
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

# Marquee text

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Scrolls slotted text that is wider than its box back and forth.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Text that fits doesn't move. Longer text scrolls to its end, pauses, scrolls back and pauses again.
- `behaviour.2` Scrolls the other way in right-to-left documents.
- `behaviour.3` With pause on hover, hovering or touching stops the scroll and leaving starts it again.
- `behaviour.4` Mismatch: the code restarts the animation when a `text` property changes, but there is no such property, so new slotted text keeps the old scroll distance.
- `behaviour.5` The animation runs even when reduced motion is asked for.

**Content** `[review]`

- `content.1` Text doesn't wrap and can't be selected.

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that moves the text with a transform on each animation frame.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
