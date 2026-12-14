---
component: Fan favorite button
element: ha-fan-favorite-button
code:
  - src/components/fan/ha-fan-favorite-button.ts
figma: "[open]"
related:
  - src/components/ha-control-button.record.md
  - src/components/ha-attribute-icon.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Fan favorite button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. One fan favorite in the fan more-info dialog, built on `ha-control-button`. The favorites list that renders it handles applying, selecting, saving and deleting the favorite.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **button**: a control button with a pill shape.
2. **segments**: a row inside the button, one segment for each value the favorite sets.
3. **speed segment**: always present.
4. **direction segment**: present when the favorite sets a direction the fan supports.
5. **oscillation segment**: present when the favorite sets oscillation and the fan supports it.
6. **separator**: a thin vertical line between two segments.

### Statements

**Function** `[review]`

- `function.1` Shows one fan favorite as a single button.
- `function.2` Shows only the values of features the fan supports. A value saved for a feature the fan no longer supports is not shown.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Active: the favorite matches the current state of the fan. The button takes the active background colour from the favorites list.
- `state.2` Disabled: follows the disabled state of the control button.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` For a fan with few speeds, the speed segment shows the same speed icon or speed number as the speed buttons in the fan controls.
- `content.2` For a fan with many speeds, the speed segment shows the speed as a percentage, like the speed slider.
- `content.3` The direction segment shows the direction icon of the fan.
- `content.4` The oscillation segment shows an oscillating or not oscillating icon.

**Accessibility** `[review]`

- `accessibility.1` The segments are hidden from assistive technology. The label given by the favorites list names the whole favorite.
- `accessibility.2` The active state is shown only by the background colour, so it isn't announced.

**Integration** `[review]`

- `integration.1` Rendered by the fan favorites in the fan more-info dialog, inside the shared more-info favorites list.
- `integration.2` Gets formatters and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-control-button` with the segments as its content.
- The speed segment follows the fan's default speed style: buttons for few speeds, a slider for many.
- The active background comes from the `--favorite-item-active-background-color` custom property, set by the parent.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                                       | Reason                                                   | By           |
| ---------- | -------------------------------------------------------------- | -------------------------------------------------------- | ------------ |
| 2026-10-26 | One button per favorite, with a segment for each value it sets | Fan favorites set several values, like a small scene     | PR #55293    |
| 2026-10-26 | The speed segment matches the speed control of the fan         | So a favorite reads the same as the control that sets it | code comment |
