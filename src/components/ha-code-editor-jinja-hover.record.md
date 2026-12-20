---
component: Code editor Jinja hover
element: ha-code-editor-jinja-hover
code:
  - src/components/ha-code-editor-jinja-hover.ts
figma: "[open]"
related:
  - src/components/ha-code-editor.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Code editor Jinja hover

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Internal part of `ha-code-editor`, not for direct use. Only created by the Jinja completion helper in `src/resources/jinja_ha_completions.ts`, as the hover tooltip for a Jinja function or filter.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **signature**: the name in bold, with its detail in brackets, in the code font.
2. **documentation link**: optional help icon at the end of the header.
3. **description**: optional text below the header.

### Statements

**Function** `[review]`

- `function.1` The documentation link opens in a new tab.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The helper only creates the tooltip when the completion has a description or a detail.

**Content** `[review]`

- `content.1` Mismatch: the link text "Open documentation" is English in the component. The helper only replaces it when the caller passes a translated text.

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the documentation link is icon only. Its name comes only from `title`.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own layout. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
