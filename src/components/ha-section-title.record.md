---
component: Section title
element: ha-section-title
code:
  - src/components/ha-section-title.ts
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

# Section title

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A title for a group of items in a list.

### Out of scope

`[open]`

### Anatomy

`[open]`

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

- `content.1` The title text goes in the default slot. It is bold, on a tinted background.

**Accessibility** `[review]`

- `accessibility.1` It has no heading role, so screen readers don't treat it as a heading.

**Integration** `[review]`

- `integration.1` Used for the section titles in `ha-picker-combo-box`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with a slot and styles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
