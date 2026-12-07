---
component: Network adapters
element: ha-network
code:
  - src/components/ha-network.ts
figma: "[open]"
related:
  - src/components/ha-checkbox.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Network adapters

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Checkboxes to choose the network adapters Home Assistant uses.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **auto configure**: an `ha-checkbox` with the detected adapters and their addresses.
2. **adapters**: one `ha-checkbox` per adapter, with its addresses, and a star for the default one.

### Statements

**Function** `[review]`

- `function.1` With auto configure on, no adapters are set. Turning it off selects the default adapter.
- `function.2` Fires `network-config-changed` with the chosen adapters.

**Variants**

`[open]`

**States** `[review]`

- `state.1` The adapter list shows when adapters are set or auto configure was turned off.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Addresses are shown with their network prefix.
- `content.2` Text is localised with keys from the network settings page.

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

A `LitElement` that renders `ha-checkbox` elements from the network config.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
