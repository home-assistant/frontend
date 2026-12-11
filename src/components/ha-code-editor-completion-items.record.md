---
component: Code editor completion items
element: ha-code-editor-completion-items
code:
  - src/components/ha-code-editor-completion-items.ts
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

# Code editor completion items

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Internal part of `ha-code-editor`, not for direct use. Also rendered by `ha-code-editor-jinja-arg-hover`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: bold text, followed by a colon.
2. **value**: the text, with an optional raw value in brackets in a code block.

### Statements

**Function** `[review]`

- `function.1` Shows label and value pairs in a two-column grid, as completion info.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The raw value only shows when the caller passes one.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` The code block is transparent when the theme sets no code background colour.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own grid layout. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision          | Reason                                                             | By             |
| ---------- | ----------------- | ------------------------------------------------------------------ | -------------- |
| 2026-12-08 | Invalid CSS fixed | Fallback `none` changed to `transparent`, which keeps today's look | matthiasdebaat |
