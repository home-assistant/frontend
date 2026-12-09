---
component: Navigation list
element: ha-list-nav
code:
  - src/components/list/ha-list-nav.ts
figma: "[open]"
related:
  - src/components/list/ha-list-base.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Navigation list

## 1. Requirements

### Purpose

`[review]`

A list of places people go to. It wraps the list in a navigation landmark.

### Scope

`[review]`

Extends `ha-list-base`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **nav**: a `<nav>` landmark around the list.
2. **list**: the inner list with the `list` role. It has no padding of its own.
3. **row**: one link, an `ha-list-item-button` with a link.

### Statements

**Function** `[review]`

- `function.1` Holds a list of links, inside a navigation landmark.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Rows should be `ha-list-item-button` with a link.

**Accessibility** `[review]`

- `accessibility.1` The `<nav>` is the landmark, and the `aria-label` is moved onto it.
- `accessibility.2` The inner div has the `list` role. The host has no role.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `HaListBase`, removes the host role and renders a `<nav>` around the list.

## 4. Usage

`[review]`

**When to use**

- A list of places people go to, with a chevron at the end of each row.

**Use something else**

- A list that people scan, or with rows that run an action: a list (`src/components/list/ha-list-base.record.md`).
- A list people pick from: a selectable list (`src/components/list/ha-list-selectable.record.md`).

**Guidelines**

- Give the list a name, so people can tell the landmarks of a page apart.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                     | By                |
| ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | No host role                        | The inner `<nav>` carries the landmark and the inner div keeps the list semantics                          | code comment      |
| before record | Migrated from the contributors site | [List](https://contributors.home-assistant.io/design/components/list/), contributors site commit `270b5a8` | contributors site |
