---
component: State badge
element: state-badge
code:
  - src/components/entity/state-badge.ts
figma: "[open]"
related:
  - src/components/ha-state-icon.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# State badge

## 1. Requirements

### Purpose

`[review]`

The state badge puts the icon of an entity in its state in a round badge, and adds the colour. A light that is on can show its colour and brightness. It is the icon at the start of an entity row, in the more info dialog header, in pickers and in many other places.

### Scope

`[review]`

Built on `LitElement`. A round badge with an entity's state icon or picture.

### Out of scope

`[review]`

- An icon that is not about an entity. That is a plain icon.
- A value with a label in a compact pill. That is a badge.

### Anatomy

`[review]`

1. **icon**: an `ha-state-icon`, coloured by state when colouring is on.
2. **picture**: the entity picture or an override image, as the host's background.
3. **missing**: an alert icon when there is no entity and no override.
4. **badge**: the container, round by default. It shows the entity picture as its background when there is one.

### Statements

**Function** `[review]`

- `function.1` Shows an entity's icon or picture, optionally coloured by its state.

**Variants** `[review]`

- `variant.1` Colour: `state`, `none` or a theme or CSS colour. A custom colour only applies while the entity is active.
- `variant.2` Without a colour, lights are coloured by state.
- `variant.3` Override icon and override image replace the entity's own.
- `variant.4` With colours off, nothing is coloured, lights included.
- `variant.5` With state colours on, the colour comes from the theme. The badge uses the most specific colour the theme defines: for the domain, device class and state; for the domain and state; for the domain while active or inactive; or for any entity while active or inactive.
- `variant.6` Whether a state counts as active depends on the domain. On, open, home and playing are active. Off, closed, not home and locked are not.
- `variant.7` A theme colour for the state applies even when the entity is inactive, like the locked colour for a locked lock. An inactive state without a colour of its own keeps the default.
- `variant.8` Only domains that have state colours get them. A sensor, for example, keeps the default colour. Battery sensors are the exception: their colour follows the battery level.
- `variant.9` With state colours, an unavailable entity gets the unavailable colour, whatever its domain. With a custom colour, or without state colours, it keeps the default colour.
- `variant.10` Mismatch: an RGB colour, or a climate action, overwrites the unavailable colour, so an unavailable entity can look like it is working.

**States** `[review]`

- `state.1` With a picture, the icon is hidden.
- `state.2` Light colour and brightness, and the climate action, change the icon colour and brightness.
- `state.3` Update entities have square corners. Media players and other pictures use their own corner shape.
- `state.4` Focus: a fill behind the icon, or a border around a picture.
- `state.5` The colour and brightness of the icon change with a transition.
- `state.6` An icon set on the badge wins over the entity picture.
- `state.7` An unavailable camera or image entity shows its icon, not its picture. The picture comes from the entity itself, so it can't load while the entity is unavailable.

**Behaviour** `[review]`

- `behaviour.1` Camera pictures are requested at a small size.
- `behaviour.2` In dark mode, brand pictures use their dark variant.
- `behaviour.3` Pictures are cleared on disconnect and loaded again on connect.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The picture is a background image, so it has no text alternative.
- `accessibility.2` The missing state alert icon has no accessible name.
- `accessibility.3` The state badge is not focusable on its own. The page around it can make it focusable.
- `accessibility.4` The badge adds nothing to what a screen reader reads, so the state must be in text nearby, like the state in an entity row.

**Integration** `[review]`

- `integration.1` Gets the connection, the brands access token and the theme from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-state-icon` and sets the picture as its own background.
- The missing state uses a hard-coded colour, not a theme token.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- Every place where an entity is shown with an icon, like the start of an entity row, the more info dialog header and pickers.

**Use something else**

- Only the icon, in the colour of its surroundings: a state icon (`src/components/ha-state-icon.record.md`).
- A value with a label in a compact pill: a badge (`src/components/ha-badge.record.md`), with a state icon in its icon slot.

**Guidelines**

- Let the state badge pick the icon, so it follows the state. Don't pick an icon yourself based on the domain or the state.
- Use the state badge whenever you show an entity. An icon picked by hand skips the icon that people or integrations set, and doesn't change with the state.
- Where people configure a card or a row, let them choose state colours with the **Show state color** option.

## 5. Decision log

| Date          | Decision                                                                                                             | Reason                                                                                                                                  | By                        |
| ------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| before record | `stateColor` can't be a boolean attribute                                                                            | Undefined differs from false: when undefined, lights are still coloured. It is deprecated in favour of `color`.                         | code comment              |
| before record | The picture is loaded again on connect                                                                               | To get a new auth token.                                                                                                                | code comment              |
| before record | The picture is cleared on disconnect                                                                                 | So it isn't fetched with an old token on reconnect.                                                                                     | code comment              |
| before record | The picture updates when the theme changes                                                                           | Brand pictures have a dark variant.                                                                                                     | code comment              |
| before record | Picture URLs are signed through the connection                                                                       | Brand pictures need an access token. Without a way to sign, a brand request would be rejected, so it is skipped until it can be signed. | code comment              |
| before record | Migrated from the contributors site                                                                                  | [State icon](https://contributors.home-assistant.io/design/components/state-icon/), contributors site commit `270b5a8`                  | contributors site         |
| 2026-12-05    | A theme state colour applies to inactive entities too                                                                | Design review of #56520: the code is the source of truth                                                                                | Matthias (matthiasdebaat) |
| 2026-12-05    | An unavailable entity gets the unavailable colour; the overrides by an RGB colour or a climate action are a Mismatch | Design review of #56520: the code is the source of truth                                                                                | Matthias (matthiasdebaat) |
