---
component: Trace logbook
element: ha-trace-logbook
code:
  - src/components/trace/ha-trace-logbook.ts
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

# Trace logbook

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows the logbook entries of a trace, with a note that not all entries may be related.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **entries**: `ha-logbook-renderer` without details.
2. **note**: `hat-logbook-note`.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Without entries, a localised message shows instead.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Renders `ha-logbook-renderer` from `src/panels/logbook/`.
- `integration.2` Used by the automation and script trace pages.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-logbook-renderer` and `hat-logbook-note`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
