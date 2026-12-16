---
component: State icon
element: ha-state-icon
code:
  - src/components/ha-state-icon.ts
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

# State icon

## 1. Requirements

### Purpose

`[review]`

Every entity has an icon, and the icon follows its state. A door sensor shows an open door when the door is open, and a closed one when it is closed. People read the state of their home from these icons, often before they read any text. The state icon picks the icon for an entity in its state. It has no colour of its own.

### Scope

`[review]`

A `LitElement` that shows the icon for an entity and its state.

### Out of scope

`[review]`

- An icon that is not about an entity. That is a plain icon.
- Colour, the round container and pictures. That is the state badge.

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Uses, in order: an icon passed in, the icon set in the entity registry, the icon attribute of the state, then the icon from the icon translations.
- `function.2` Falls back to a built-in icon for the domain when the icon can't be looked up.
- `function.3` After the icon translations, it uses a built-in icon for a few domains whose icon depends on more than the state, like the sun, updates and device trackers. Then the default icon of the domain, for the device class and state.
- `function.4` An unknown domain gets a bookmark icon as its fallback.

**Variants** `[review]`

- `variant.1` The state icon is just the icon, in the colour of its surroundings.

**States** `[review]`

- `state.1` While the icon is being looked up, nothing is shown.
- `state.2` A state value can be passed to show the icon for another state than the current one.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` With `stateTitle`, the host's `title` is the formatted entity state.
- `accessibility.2` The icon itself has no accessible name.
- `accessibility.3` The state must be in text nearby, like the state in an entity row.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-icon` or `ha-svg-icon`. It reads registries, config and connection from context. No custom properties of its own.

## 4. Usage

`[review]`

**When to use**

- Every place where an entity is shown with an icon.

**Use something else**

- The icon with the state colour, the round container and the entity picture: a state badge (`src/components/entity/state-badge.record.md`).
- A value with a label in a compact pill: a badge (`src/components/ha-badge.record.md`), with a state icon in its icon slot.

**Guidelines**

- Let the state icon pick the icon, so it follows the state. Don't pick an icon yourself based on the domain or the state.
- Use the state icon whenever you show an entity. An icon picked by hand skips the icon that people or integrations set, and doesn't change with the state.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                                 | By                |
| ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [State icon](https://contributors.home-assistant.io/design/components/state-icon/), contributors site commit `270b5a8` | contributors site |
