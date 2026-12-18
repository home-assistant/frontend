---
component: Badge
element: ha-badge
code:
  - src/components/ha-badge.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Badge

## 1. Requirements

### Purpose

`[review]`

A badge shows one thing at a glance: a state, a value or a count. It powers the badges at the top of a dashboard, like the entity badge and the energy total badges. It is a compact pill with an optional icon, an optional label and the value.

### Scope

`[review]`

A `LitElement` with a card-styled pill, an `ha-ripple` and slots.

### Out of scope

`[review]`

- More than one fact. That is a card.
- A message that needs to be read, like an error. That is an alert.
- An action that is not about the value it shows. That is a button.

### Anatomy

`[review]`

1. **container**: the pill with the card background and border.
2. **icon**: the `icon` slot, in the badge colour. A slotted image is cropped to the badge shape.
3. **label**: optional small secondary text above the content.
4. **content**: the default slot, with the value or state.

### Statements

**Function** `[review]`

- `function.1` Shows a single fact, like a temperature, the state of a light or a count.

**Variants** `[review]`

- `variant.1` Type: `badge` (default) or `button`.
- `variant.2` Icon only: no label or content, no padding.
- `variant.3` A button badge is for when selecting it does something, like opening the more info dialog of an entity.
- `variant.4` A button badge gets a pointer cursor.

**States** `[review]`

- `state.1` Button: focusable, with a ripple on hover and press.
- `state.2` Focus visible: the border and a ring take the badge colour.
- `state.3` A static badge has no hover, focus or pressed state.
- `state.4` The hover and pressed overlays are in the badge colour. Pressed is stronger than hover.
- `state.5` The focus change is animated.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` As a button it has the `button` role.
- `accessibility.2` An icon-only button takes its accessible name from the accessible label.
- `accessibility.3` As a button, the badge is focusable with the `button` role. The page that uses it handles Enter and Space.
- `accessibility.4` Tab moves focus to a button badge. A static badge can't be focused.
- `accessibility.5` A screen reader reads the label and the content.
- `accessibility.6` An icon only badge has no text of its own, so the page that uses it must give it a name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-ripple` and slots. It reads the card theme variables.
- Theme-facing custom properties are public API.
- The container uses the configured badge size as its minimum height and grows when the label and content need more room.
- The label uses a relative line height so the space it occupies grows with its font size instead of overlapping the content below it.
- The label is a text, or slotted content when it holds more than a text, like a value that keeps updating.

## 4. Usage

`[review]`

**When to use**

- A single fact, like a temperature, the state of a light or a count.
- A compact shortcut to more detail, like opening the more info dialog of an entity.

**Use something else**

- A message that needs to be read, like an error: an alert (`src/components/ha-alert.record.md`).
- An action that is not about the value it shows: a button (`src/components/ha-button.record.md`).
- The older round badge: a label badge (`src/components/ha-label-badge.record.md`).

**Guidelines**

- Keep the content to a value with its unit, or a state. Don't put a sentence in a badge.
- Keep a badge to a single fact. If you need more room, use a card.
- Use the label to say what the value is about, like the area or the entity name. Leave it out when the icon and value already make that clear.
- Only make a badge a button badge when selecting it does something. Don't make a badge look selectable when it isn't.
- Use an icon only badge only for icons people recognise without text. Otherwise, keep the text.
- The page that uses a button badge handles Enter and Space.

## 5. Decision log

| Date          | Decision                                                                    | Reason                                                                                                       | By                        |
| ------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------- |
| before record | The corners of a slotted picture follow the badge corners, slightly smaller | The picture sits inside the badge, so the two shapes stay concentric                                         | code comment              |
| before record | Migrated from the contributors site                                         | [Badge](https://contributors.home-assistant.io/design/components/badge/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | The page that uses a button badge handles Enter and Space                   | Design review of #56520; the entity, alert and shortcut badges do this through the action handler            | Matthias (matthiasdebaat) |
