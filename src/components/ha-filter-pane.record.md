---
component: Filter pane
element: ha-filter-pane
code:
  - src/components/ha-filter-pane.ts
figma: "[open]"
related:
  - src/components/ha-filter-pane-chip.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Filter pane

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Holds filter panels for a page that is not a data table. A column next to the content on wide screens, a bottom sheet on narrow ones.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: on wide screens, an active `ha-filter-pane-chip` and the clear button.
2. **content**: the default slot with the filter panels. Scrolls on its own.
3. **sheet**: on narrow screens, an `ha-adaptive-dialog` with the title, the clear button in the header and a footer button.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Wide: a column with a header and scrolling content.
- `variant.2` Narrow: a bottom sheet that takes no space in the page layout.

**States** `[review]`

- `state.1` The clear button only shows when there are active filters.
- `state.2` Disabled: the chip and the clear button are disabled.

**Behaviour** `[review]`

- `behaviour.1` The page decides whether the pane is shown. The chip, and closing the sheet, ask the page to close it.
- `behaviour.2` The clear button asks the page to clear the filters.
- `behaviour.3` The footer button closes the sheet. It reads close, or shows the number of results when the page gives one.
- `behaviour.4` The pane can be highlighted on request.

**Content** `[review]`

- `content.1` The header label defaults to the localised word for filters.

**Accessibility** `[review]`

- `accessibility.1` The clear button has a localised label.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-filter-pane-chip` on wide screens and `ha-adaptive-dialog` on narrow ones.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                              | Reason                                                                                                           | By           |
| ------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The page keeps ownership of whether the pane is shown | So it can also open it from elsewhere, like an empty state, and hide its own toolbar chip while the pane is open | code comment |
| before record | On narrow screens the host takes no space             | The bottom sheet positions itself                                                                                | code comment |
| before record | The sheet has a fixed height                          | So it doesn't resize while filtering                                                                             | code comment |
