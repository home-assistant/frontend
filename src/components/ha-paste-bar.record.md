---
component: Paste bar
element: ha-paste-bar
code:
  - src/components/ha-paste-bar.ts
figma: "[open]"
related:
  - src/components/ha-action-bar.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Paste bar

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-action-bar`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Renders one filled paste `ha-button` with a paste icon and the given label, instead of the parent's slot.
- `function.2` Fires `paste-element` when the button is clicked.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The label is given by the caller, already localised.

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

Extends `HaActionBar` and replaces its render. Keeps the parent's styles.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
