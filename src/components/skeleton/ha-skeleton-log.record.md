---
component: Log skeleton
element: ha-skeleton-log
code:
  - src/components/skeleton/ha-skeleton-log.ts
figma: "[open]"
related:
  - src/components/skeleton/ha-skeleton-text.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Log skeleton

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows `ha-skeleton-text` lines while a log loads.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **line**: an `ha-skeleton-text`, with a different width per line.

### Statements

**Function** `[review]`

- `function.1` A placeholder for log lines.

**Variants** `[review]`

- `variant.1` Fill (default): covers its nearest positioned ancestor and shows as many whole lines as fit, so it never scrolls.
- `variant.2` Fixed lines: shows the set number of lines in the flow.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Fades in when it appears.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The lines are grouped in an element with the progress bar role, named by the label. The label isn't shown.
- `accessibility.2` Without a label, the progress bar has no accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-fade-in` and `ha-skeleton-text` lines, and counts the lines that fit with a resize controller.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                    | Reason                                                    | By           |
| ------------- | --------------------------- | --------------------------------------------------------- | ------------ |
| before record | Lines have different widths | So the placeholder reads as log lines rather than a block | code comment |
