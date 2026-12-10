---
component: Automation row live test
element: ha-automation-row-live-test
code:
  - src/components/automation/ha-automation-row-live-test.ts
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

# Automation row live test

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A status icon that sits on the corner of its positioned parent.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` State: `pass`, `fail`, `invalid`, `unknown` (default). Each state has its own icon and colour.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The indicator has the `status` role, is focusable and takes its accessible name from the label.

**Integration** `[review]`

- `integration.1` It is absolutely positioned, so the parent must be positioned. `ha-automation-condition-live-test` does that.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders an `ha-svg-icon`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                          | Reason                                         | By             |
| ---------- | --------------------------------- | ---------------------------------------------- | -------------- |
| 2026-12-05 | JSDoc corrected to match the code | Mismatch fixed in the JSDoc: `state.2` removed | matthiasdebaat |
