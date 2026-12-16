---
component: Markdown
element: ha-markdown
code:
  - src/components/ha-markdown.ts
figma: "[open]"
related:
  - src/components/ha-markdown-element.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Markdown

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Wraps `ha-markdown-element` and styles the rendered Markdown.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Renders nothing when there is no content.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The first and last element have no outer margin.
- `content.2` Task list items have no bullet.
- `content.3` Wide tables and code blocks scroll on their own.
- `content.4` Tables with `role="presentation"` follow their `border` and `valign` attributes.
- `content.5` Text can be selected.

**Accessibility** `[review]`

- `accessibility.1` The footnotes heading is hidden visually but read out by screen readers.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that passes its options to `ha-markdown-element` and waits for it in `updateComplete`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                 | Reason                                                                    | By           |
| ------------- | ---------------------------------------- | ------------------------------------------------------------------------- | ------------ |
| before record | URLs can be rewritten                    | Some content, like a README, has relative addresses that belong elsewhere | code comment |
| before record | The footnotes heading is visually hidden | So screen readers read it out but it isn't shown, like on GitHub          | code comment |
