---
component: List item value
element: ha-list-item-value
code:
  - src/components/item/ha-list-item-value.ts
figma: "[open]"
related:
  - src/components/item/ha-list-item-base.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# List item value

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-list-item-base`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: the label column at the start, in secondary text colour.
2. **value**: the default slot, aligned to the end.

### Statements

**Function** `[review]`

- `function.1` A non-interactive row with a label and a value.

**Variants** `[review]`

- `variant.1` More compact than the parent row.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The value can hold rich content, like links or more lines.
- `content.2` The value column has a maximum width and long words break anywhere.

**Accessibility** `[review]`

- `accessibility.1` The label is plain text, not linked to the value.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaListItemBase` and replaces the inner content with a label and a value column.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
