---
component: Dialog header
element: ha-dialog-header
code:
  - src/components/ha-dialog-header.ts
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

# Dialog header

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **navigation icon**: leading action, like close or back.
2. **title**: the title text.
3. **subtitle**: optional text above or below the title.
4. **action items**: trailing actions.
5. **below**: the default slot, under the header bar.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Subtitle position: `above` or `below` (default).
- `variant.2` Show border: a line below the header.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Title and subtitle stay on one line and are cut off, unless the theme lets them wrap.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` `ha-dialog` uses it as its default header and shows the border when the body is scrolled.
- `integration.2` The border colour reads the older dialog divider colour property.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with slots in a flex row.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                          | Reason                                                 | By             |
| ---------- | --------------------------------- | ------------------------------------------------------ | -------------- |
| 2026-12-05 | JSDoc corrected to match the code | Mismatch fixed in the JSDoc: `integration.2` rewritten | matthiasdebaat |
