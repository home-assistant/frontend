---
component: Media browser list row
element: ha-media-player-browse-list-item
code:
  - src/components/media-player/ha-media-player-browse-list-item.ts
figma: "[open]"
related:
  - src/components/item/ha-list-item-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Media browser list row

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-list-item-button`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **graphic**: always reserved next to the title. Holds the thumbnail and the start slot.
2. **thumbnail**: `ha-media-browser-thumbnail`, when the row has one.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Show images: taller rows and a larger graphic.
- `variant.2` Not shown: italic, secondary text, for the row that counts hidden items.

**States** `[review]`

- `state.1` Not interactive: the row is plain text instead of a button.
- `state.2` A play button in the start slot stays hidden until hover, unless it is marked to show.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: a play button over a thumbnail only shows on hover. Keyboard focus doesn't show it.

**Integration** `[review]`

- `integration.1` Rendered inside the shadow root of `ha-list-virtualized`, so it carries its own styles.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `HaListItemButton`, overrides how the control and the start are rendered, and adds styles.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                        | Reason                        | By           |
| ------------- | ------------------------------- | ----------------------------- | ------------ |
| before record | The graphic is always reserved  | So titles line up across rows | code comment |
| before record | The not shown row is plain text | It isn't a button             | code comment |
