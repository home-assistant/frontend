---
component: Tab
element: ha-tab
code:
  - src/components/ha-tab.ts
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

# Tab

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` tab for page tabs. Used by `hass-tabs-subpage`, inside a link.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: optional slotted icon.
2. **name**: the tab text. It is cut off with an ellipsis.
3. **badge**: optional short note next to the name.
4. **dot**: replaces the badge on narrow tabs.
5. **ripple**: press feedback.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Wide (default): icon, name and badge in a row, with an underline on the active tab.
- `variant.2` Narrow: icon above the name. The badge becomes a dot on the icon.

**States** `[review]`

- `state.1` Active: the primary colour, and an underline when not narrow.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` On narrow tabs the badge is hidden from view but still read as part of the link name.
- `accessibility.2` The tab has no role, focus or selected state of its own. The link around it in `hass-tabs-subpage` carries the focus and `aria-current`.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own layout and `ha-ripple`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                 | Reason                                           | By           |
| ------------- | -------------------------------------------------------- | ------------------------------------------------ | ------------ |
| before record | Narrow tabs show a dot instead of the badge              | There is no room for the badge                   | code comment |
| before record | The badge stays in the accessibility tree on narrow tabs | So it is still read out as part of the link name | code comment |
