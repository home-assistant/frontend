---
component: Row item
element: ha-row-item
code:
  - src/components/item/ha-row-item.ts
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

# Row item

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A row layout with no role of its own.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **base**: the row container.
2. **start**: optional leading content, usually an icon or avatar.
3. **content**: the middle column, or anything put in the content slot.
4. **headline**: the primary text.
5. **supporting text**: the secondary text, smaller and in secondary colour.
6. **end**: optional trailing content, usually meta or a chevron.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: the text uses the disabled colour and the row takes no pointer input.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Headline and supporting text are cut to one line unless wrapping is on for each.
- `content.2` A slot for the headline or supporting text replaces the attribute text.
- `content.3` The start and end containers are hidden when they hold only whitespace.

**Accessibility** `[review]`

- `accessibility.1` Has no role. Use `ha-list-item-base` and its subclasses for list semantics.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with a flex row. Subclasses override its render parts.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
