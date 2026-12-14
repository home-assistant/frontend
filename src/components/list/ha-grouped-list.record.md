---
component: Grouped list
element: ha-grouped-list
code:
  - src/components/list/ha-grouped-list.ts
figma: "[open]"
related:
  - src/components/list/ha-list-base.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Grouped list

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-list-base`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: optional text above the frame.
2. **frame**: a bordered, rounded box with the rows.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Rows are separated by thin lines.
- `content.2` The header lines up with the rows' text.

**Accessibility** `[review]`

- `accessibility.1` The frame has the `list` role and is labelled by the header. The host has no role.
- `accessibility.2` Mismatch: the inherited `aria-label` stays on the host, which has no role, so it doesn't name the list.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaListBase`, removes the host role and renders a header and a framed list.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                      | Reason                                        | By           |
| ------------- | --------------------------------------------- | --------------------------------------------- | ------------ |
| before record | The frame carries the list role, not the host | So the header stays out of the list semantics | code comment |
