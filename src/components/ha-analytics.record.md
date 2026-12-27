---
component: Analytics preferences
element: ha-analytics
code:
  - src/components/ha-analytics.ts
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

# Analytics preferences

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders a list of `ha-list-item-switch` rows.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **base row**: the switch for basic analytics.
2. **usage and statistics rows**: switches that depend on basic analytics, each with a tooltip.
3. **diagnostics row**: the switch for diagnostics.

### Statements

**Function** `[review]`

- `function.1` Edits the analytics preferences and fires the new set.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Loading: the base and diagnostics switches are disabled.
- `state.2` Base off: the usage and statistics rows show a tooltip that base analytics is needed.
- `state.3` Mismatch: while loading, the base and diagnostics switches are disabled, but the usage and statistics switches aren't.

**Behaviour** `[review]`

- `behaviour.1` Turning on usage or statistics also turns on base analytics.
- `behaviour.2` Turning off base analytics also turns off usage and statistics.

**Content** `[review]`

- `content.1` Texts come from the onboarding or the config panel translations.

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

A `LitElement` that renders `ha-list-item-switch` and `ha-tooltip`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
