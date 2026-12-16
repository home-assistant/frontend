---
component: State label badge
element: ha-state-label-badge
code:
  - src/components/entity/ha-state-label-badge.ts
figma: "[open]"
related:
  - src/components/ha-label-badge.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# State label badge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-label-badge` for an entity, with its icon, picture or value and a short state label.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **badge**: an `ha-label-badge`.
2. **content**: an icon, a picture or the value, inside the badge.
3. **label**: the unit, a short state text or the time left on a timer.
4. **description**: the entity name, only when the name is shown.

### Statements

**Function** `[review]`

- `function.1` Shows an entity's state as a label badge.

**Variants** `[review]`

- `variant.1` Show name: adds the entity name, or a given name, below the badge.

**States** `[review]`

- `state.1` No entity: a warning badge with an alert icon and a localised entity not found text.
- `state.2` Unavailable and unknown: a short localised label, and a dash as the value.
- `state.3` Badges for binary sensors use a different colour from the others.

**Behaviour** `[review]`

- `behaviour.1` Content order: a given icon, a given image, the entity picture, the state icon for some domains, else the value.
- `behaviour.2` Alarm panels, binary sensors, device trackers, people, scenes, sun, timers and moon sensors show an icon instead of a value.
- `behaviour.3` For an active timer the label counts down every second. The count stops when the component is disconnected.
- `behaviour.4` Long values use a smaller font.

**Content** `[review]`

- `content.1` Alarm panel, device tracker and person states use special short translations. Other person and device tracker states, such as zone names, are shown as they are.
- `content.2` Labels with a unit are not changed to upper case and are always shown left to right.

**Accessibility** `[review]`

- `accessibility.1` The host shows a pointer cursor, but the component has no click handling or role of its own.

**Integration** `[review]`

- `integration.1` Gets formatters, localisation and the entity registry entry from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-label-badge` with `ha-state-icon`.
- The styles define colour classes that the component never applies.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                               | Reason                                   | By           |
| ------------- | ------------------------------------------------------ | ---------------------------------------- | ------------ |
| before record | Some domains use special short state translations      | So the text fits within the badge label. | code comment |
| before record | Person and device tracker states are shown as they are | Their state can be a zone name.          | code comment |
