---
component: Assist pipeline selector
element: ha-selector-assist_pipeline
code:
  - src/components/ha-selector/ha-selector-assist-pipeline.ts
figma: "[open]"
related:
  - src/components/ha-assist-pipeline-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Assist pipeline selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-assist-pipeline-picker`.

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

- `content.1` The last used pipeline is offered when the selector asks for it.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `assist_pipeline` selector type.
- `integration.2` The pipeline picker is inline, so the width rule doesn't apply to it. It fills the width through the select inside it.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-assist-pipeline-picker` and passes the selector inputs to it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision          | Reason                                                 | By             |
| ---------- | ----------------- | ------------------------------------------------------ | -------------- |
| 2026-12-08 | Invalid CSS fixed | The width rule now targets `ha-assist-pipeline-picker` | matthiasdebaat |
