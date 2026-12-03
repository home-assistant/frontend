---
component: Navigation list
element: ha-list-nav
code:
  - src/components/list/ha-list-nav.ts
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

# Navigation list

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

1. **nav**: a `<nav>` landmark around the list.
2. **base**: the inner list with the `list` role.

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

- `content.1` Rows should be `ha-list-item-button` with a link.

**Accessibility** `[review]`

- `accessibility.1` The `<nav>` is the landmark, and the `aria-label` is moved onto it.
- `accessibility.2` The inner div has the `list` role. The host has no role.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `HaListBase`, removes the host role and renders a `<nav>` around the list.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision     | Reason                                                                            | By           |
| ------------- | ------------ | --------------------------------------------------------------------------------- | ------------ |
| before record | No host role | The inner `<nav>` carries the landmark and the inner div keeps the list semantics | code comment |
