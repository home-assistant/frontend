---
component: Lawn mower action button
element: ha-lawn_mower-action-button
code:
  - src/components/ha-lawn_mower-action-button.ts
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

# Lawn mower action button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders one `ha-button` for the next action of a lawn mower entity.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows the action that fits the mower's state: dock while mowing, start when docked or idle, pause while returning, resume when paused.
- `function.2` Calls the matching `lawn_mower` service for the entity when clicked.

**Variants**

`[open]`

**States** `[review]`

- `state.1` When the state has no action, or the entity doesn't support it, a disabled button shows the formatted state instead.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Action names are localised.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used by the lawn mower state card in `src/state-summary/`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders a plain `ha-button`. Reads the API and formatters from context.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
