---
component: Date selector
element: ha-selector-date
code:
  - src/components/ha-selector/ha-selector-date.ts
figma: "[open]"
related:
  - src/components/ha-date-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Date selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-date-input`.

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

**Behaviour** `[review]`

- `behaviour.1` Only a string value is passed on.
- `behaviour.2` Validity comes from the date input.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `date` selector type.
- `integration.2` Reads the locale from context.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-date-input` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
