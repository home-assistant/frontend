---
component: Blueprint picker
element: ha-blueprint-picker
code:
  - src/components/ha-blueprint-picker.ts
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

# Blueprint picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders `ha-select` with blueprints.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Picks a blueprint of one domain, automation by default.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Fetches the blueprints when none are given.
- `behaviour.2` Blueprints with an error are left out. The rest are sorted by name.
- `behaviour.3` Fires its change events on the next task, not right away.
- `behaviour.4` Mismatch: `open()` sets `menuOpen` on `ha-select`, which `ha-select` doesn't declare, so it likely does nothing.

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

A `LitElement` that renders `ha-select`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
