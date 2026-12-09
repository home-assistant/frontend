---
component: SVG icon
element: ha-svg-icon
code:
  - src/components/ha-svg-icon.ts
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

# SVG icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that draws an SVG path, usually an MDI icon.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **primary path**: the main shape.
2. **secondary path**: optional second shape, drawn fainter.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The SVG is always hidden from assistive technologies and is not focusable. The control around it must give the name.

**Integration** `[review]`

- `integration.1` Mismatch: the opacity custom properties are spelt `--icon-primary-opactity` and `--icon-secondary-opactity`. They look like typos of "opacity".

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders an inline SVG. Its size comes from the older `--mdc-icon-size` variable.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
