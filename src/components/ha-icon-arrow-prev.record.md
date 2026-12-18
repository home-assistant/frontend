---
component: Arrow previous icon
element: ha-icon-arrow-prev
code:
  - src/components/ha-icon-arrow-prev.ts
figma: "[open]"
related:
  - src/components/ha-svg-icon.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Arrow previous icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-svg-icon`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Shows an arrow pointing to the left, or to the right in a right-to-left layout.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The direction is read once, when the element is created. It doesn't follow later direction changes.
- `behaviour.2` The path can still be set to another icon.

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

Extends `HaSvgIcon` and only sets a default path.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
