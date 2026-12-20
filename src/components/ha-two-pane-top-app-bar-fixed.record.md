---
component: Two-pane top app bar fixed
element: ha-two-pane-top-app-bar-fixed
code:
  - src/components/ha-two-pane-top-app-bar-fixed.ts
figma: "[open]"
related:
  - src/components/ha-top-app-bar-fixed.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Two-pane top app bar fixed

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-top-app-bar-fixed`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **pane**: a side pane with its own scrolling content.
2. **pane footer**: optional content at the bottom of the pane.
3. **main**: the main content, scrolling on its own.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Pane: splits the content into a side pane and the main content. The navigation and title sit above the pane.
- `variant.2` Footer: adds a footer to the pane.

**States** `[review]`

- `state.1` Scrolled: the pane and the main content each get their own shadow under the bar once they scroll.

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

- Extends `HaTopAppBarFixed`, overrides the content and the scroll listeners, and adds styles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
