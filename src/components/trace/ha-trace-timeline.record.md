---
component: Trace timeline view
element: ha-trace-timeline
code:
  - src/components/trace/ha-trace-timeline.ts
figma: "[open]"
related:
  - src/components/trace/hat-trace-timeline.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Trace timeline view

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `hat-trace-timeline`. Turns picking on and adds a logbook note under it.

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

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Takes no `hass` object. `hat-trace-timeline` reads what it needs from context.
- `integration.2` Used by the automation and script trace pages.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that pads `hat-trace-timeline` and `hat-logbook-note`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
