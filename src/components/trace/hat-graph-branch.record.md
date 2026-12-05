---
component: Trace graph branch
element: hat-graph-branch
code:
  - src/components/trace/hat-graph-branch.ts
figma: "[open]"
related:
  - src/components/trace/hat-script-graph.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Trace graph branch

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Internal part of `hat-script-graph`, not for direct use. Lays out its children side by side and draws the connectors between them.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **head**: slot for the node above the branches.
2. **top connectors**: curves from the head to each branch.
3. **branches**: the slotted children.
4. **lines**: extend each shorter branch down to the longest.
5. **bottom connectors**: curves from each branch back to the middle.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Start: no top connectors.
- `variant.2` End: no lines or bottom connectors.
- `variant.3` Short: no bottom connectors.

**States** `[review]`

- `state.1` Tracked branches draw solid lines, the others dashed.
- `state.2` A branch the run entered but didn't finish has a tracked top curve and untracked lines after it.
- `state.3` Disabled: the connectors use the disabled colour.
- `state.4` Mismatch: the JSDoc lists the attributes `active` and `track`, but the branch has no style for either. `hat-script-graph` also sets `notEnabled` on it, which it doesn't declare.

**Behaviour** `[review]`

- `behaviour.1` Reads the size and tracked state of its children from the page and redraws when they change, also when nested nodes change.
- `behaviour.2` Tracked paths are drawn last.

**Content** `[review]`

- `content.1` The connectors mirror in right-to-left.

**Accessibility** `[review]`

- `accessibility.1` Focus has no outline.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that draws SVG paths around a slot. Its sizes and colours come from custom properties that `hat-script-graph` sets.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                     | Reason                                                                           | By           |
| ------------- | -------------------------------------------- | -------------------------------------------------------------------------------- | ------------ |
| before record | A mutation observer watches the children     | The parent renders them, so their tracked state can change without a slot change | code comment |
| before record | The branches are measured on every update    | So size changes are picked up too                                                | code comment |
| before record | Tracked branches are drawn last              | So untracked ones never cover them where paths overlap                           | code comment |
| before record | The connectors are mirrored in right-to-left | Branch positions are measured from the inline start                              | code comment |
