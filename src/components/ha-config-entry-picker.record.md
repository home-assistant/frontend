---
component: Config entry picker
element: ha-config-entry-picker
code:
  - src/components/ha-config-entry-picker.ts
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

# Config entry picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **row**: the entry title, the integration name and the integration icon.
2. **value**: the integration icon and the entry title.

### Statements

**Function** `[review]`

- `function.1` Lists config entries of the types device, hub and service, optionally only for one integration.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Renders nothing until the config entries have loaded.
- `state.2` Disabled and required are passed to the picker.

**Behaviour** `[review]`

- `behaviour.1` The config entries are loaded once, on first render. A later change of the integration does not reload them.
- `behaviour.2` Search matches the entry title first, then the integration name, then the domain.
- `behaviour.3` The change event is fired after a short delay, not in the same task as the selection.

**Content** `[review]`

- `content.1` An entry without a title shows a localised "unnamed entry" text.
- `content.2` The default label is localised.
- `content.3` Mismatch: when the value is not in the list, the field shows the hard-coded English text "Unknown".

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

A `LitElement` that renders `ha-generic-picker` with its own row and value renderers. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
