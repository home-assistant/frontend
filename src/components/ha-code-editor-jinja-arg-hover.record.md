---
component: Code editor Jinja argument hover
element: ha-code-editor-jinja-arg-hover
code:
  - src/components/ha-code-editor-jinja-arg-hover.ts
figma: "[open]"
related:
  - src/components/ha-code-editor.record.md
  - src/components/ha-code-editor-completion-items.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Code editor Jinja argument hover

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Internal part of `ha-code-editor`, not for direct use. Only created by the Jinja helper in `src/resources/jinja_ha_completions.ts`, as the hover tooltip for a string argument.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **heading**: optional bold text, like an entity, device or area name.
2. **items**: an `ha-code-editor-completion-items` grid.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The helper only creates the tooltip when there is a heading or at least one item.

**Content**

`[open]`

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

A `LitElement` that renders `ha-code-editor-completion-items`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
