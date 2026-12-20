---
component: Tab group tab
element: ha-tab-group-tab
code:
  - src/components/ha-tab-group-tab.ts
figma: "[open]"
related:
  - src/components/ha-tab-group.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Tab group tab

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome tab, from the Home Assistant fork `@home-assistant/webawesome`. The default tab of `ha-tab-group`.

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

- `state.1` Active: full opacity and the active text colour. Inactive tabs are slightly faded.
- `state.2` Hover: the text takes the active colour, on devices that support hover, unless the tab is active or disabled.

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

- Extends the Web Awesome tab and only adds styles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
