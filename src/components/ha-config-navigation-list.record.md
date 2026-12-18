---
component: Config navigation list
element: ha-config-navigation-list
code:
  - src/components/ha-config-navigation-list.ts
figma: "[open]"
related:
  - src/components/list/ha-list-nav.record.md
  - src/components/item/ha-list-item-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Config navigation list

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-list-nav` and `ha-list-item-button`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **list**: an `ha-list-nav` named by the label.
2. **item**: an `ha-list-item-button` per page, with a name and optional description.
3. **icon**: the page icon, optionally on a coloured circle.
4. **chevron**: an `ha-icon-next` at the end.

### Statements

**Function** `[review]`

- `function.1` Shows a list of pages that link to their path.

**Variants** `[review]`

- `variant.1` Has secondary: shows each page's description below its name.
- `variant.2` Narrow: hides the chevron.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` A page whose path ends in `#external-app-configuration` has no link. Clicking it asks the companion app to show its own settings screen.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The label is used as the accessible name of the navigation list.

**Integration** `[review]`

- `integration.1` Depends on the external app bridge from the config context for the companion app entry.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-list-nav` with `ha-list-item-button` items. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
