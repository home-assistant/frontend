---
component: Automation row
element: ha-automation-row
code:
  - src/components/automation/ha-automation-row.ts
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

# Automation row

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. The clickable header row of a trigger, condition or action in the automation editor.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **expand button**: optional chevron button at the start that collapses and expands the row.
2. **leading icon**: a slot for the item's icon.
3. **header**: a slot for the row title.
4. **event**: a slot for an event chip, at the end of the header.
5. **icons**: a slot for actions at the end of the row.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Link: with an `href` the content becomes a link and the icons sit outside it.
- `variant.2` Building block: the leading icon sits in a rotated square.
- `variant.3` Left chevron: shows the expand button.

**States** `[review]`

- `state.1` Collapsed: the chevron turns over.
- `state.2` Selected: an outline around the row.
- `state.3` Sort selected: an accent outline and fill, while the row is picked up for sorting.
- `state.4` Disabled: muted colours and the header is struck through.
- `state.5` Highlight: a primary tint.
- `state.6` Dim: the icons and header are faded.
- `state.7` Error: a danger fill, and a danger outline when also selected.
- `state.8` Hover: a light fill.

**Behaviour** `[review]`

- `behaviour.1` Enter and Space click the row. While sort selected they stop the sort selection instead.
- `behaviour.2` Arrow up and arrow down move the row up or down while sort selected, or with Alt held.
- `behaviour.3` The expand button fires a toggle event on click, Enter or Space, and doesn't click the row.
- `behaviour.4` `focus()` focuses the link or the row on the next frame.

**Content** `[review]`

- `content.1` Long header text breaks anywhere to fit.

**Accessibility** `[review]`

- `accessibility.1` Without `href`, the row has the `button` role and is focusable.
- `accessibility.2` The expand button's label is localised and says expand or collapse.
- `accessibility.3` Mismatch: the row has the `button` role but contains the expand button and the icons slot, so interactive controls are nested inside a button.

**Integration** `[review]`

- `integration.1` Gets localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own layout. It uses `ha-icon-button` for the expand button. No custom properties of its own.

## 4. Usage

`[open]`

- `[open]` Also used outside the automation editor: the dashboard action editor shows a perform action as a row with its target chips and a menu with Run action, Replace, Copy and Delete, and clicking it opens the action in a dialog (`hui-perform-action-editor`).

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
