---
component: Trace picker
element: ha-trace-picker
code:
  - src/components/ha-trace-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Trace picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`, opened from a button. Picks an automation or script trace.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Lists traces by start time, with how each run ended.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Each item shows the start time and a localised result, like still running, finished with its run time, stopped with a reason, or an error.
- `content.2` Each result has its own icon.
- `content.3` The button shows the picked trace's start time.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Uses translation keys of the automation trace panel.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker` with an `ha-button` in its field slot. It does not handle the picker's value change itself. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
