---
component: Vacuum state
element: ha-vacuum-state
code:
  - src/components/ha-vacuum-state.ts
figma: "[open]"
related:
  - src/components/ha-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Vacuum state

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-button`. Shows a vacuum's state as a button that runs the matching action.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` For states that have an action, like docked or cleaning, the button shows the action and runs it: start, return to base, turn on, turn off or resume.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: for other states, or when the vacuum supports no features. The button then shows the translated state.

**Behaviour**

`[open]`

**Content**

`[open]`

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

A `LitElement` that renders an `ha-button` and calls the vacuum action. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
