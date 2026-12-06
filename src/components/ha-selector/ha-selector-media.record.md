---
component: Media selector
element: ha-selector-media
code:
  - src/components/ha-selector/ha-selector-media.ts
figma: "[open]"
related:
  - src/components/ha-media-item-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Media selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders one or more `ha-media-item-picker`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single: one picker.
- `variant.2` Multiple: a label, one picker per item and an empty picker at the end.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` In multiple mode, filling the last picker adds an item and clearing one removes it. An empty list becomes no value.
- `behaviour.2` In single mode a list value shows its first item.
- `behaviour.3` In editable multiple mode, drag handles let users reorder two or more selected items. The empty picker stays at the end.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` In multiple mode the label is a plain `<label>` and isn't linked to the pickers.
- `accessibility.2` Each drag handle has an accessible name and shows its keyboard shortcuts on focus. Alt+Up and Alt+Down move the focused item.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `media` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-media-item-picker` once per item. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
