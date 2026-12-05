---
component: State badge
element: state-badge
code:
  - src/components/entity/state-badge.ts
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

# State badge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A round badge with an entity's state icon or picture.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: an `ha-state-icon`, coloured by state when colouring is on.
2. **picture**: the entity picture or an override image, as the host's background.
3. **missing**: an alert icon when there is no entity and no override.

### Statements

**Function** `[review]`

- `function.1` Shows an entity's icon or picture, optionally coloured by its state.

**Variants** `[review]`

- `variant.1` Colour: `state`, `none` or a theme or CSS colour. A custom colour only applies while the entity is active.
- `variant.2` Without a colour, lights are coloured by state.
- `variant.3` Override icon and override image replace the entity's own.

**States** `[review]`

- `state.1` With a picture, the icon is hidden.
- `state.2` Light colour and brightness, and the climate action, change the icon colour and brightness.
- `state.3` Update entities have square corners. Media players and other pictures use their own corner shape.
- `state.4` Focus: a fill behind the icon, or a border around a picture.

**Behaviour** `[review]`

- `behaviour.1` Camera pictures are requested at a small size.
- `behaviour.2` In dark mode, brand pictures use their dark variant.
- `behaviour.3` Pictures are cleared on disconnect and loaded again on connect.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The picture is a background image, so it has no text alternative.
- `accessibility.2` The missing state alert icon has no accessible name.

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

`[open]`

## 5. Decision log

| Date          | Decision                                       | Reason                                                                                                                                  | By           |
| ------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | `stateColor` can't be a boolean attribute      | Undefined differs from false: when undefined, lights are still coloured. It is deprecated in favour of `color`.                         | code comment |
| before record | The picture is loaded again on connect         | To get a new auth token.                                                                                                                | code comment |
| before record | The picture is cleared on disconnect           | So it isn't fetched with an old token on reconnect.                                                                                     | code comment |
| before record | The picture updates when the theme changes     | Brand pictures have a dark variant.                                                                                                     | code comment |
| before record | Picture URLs are signed through the connection | Brand pictures need an access token. Without a way to sign, a brand request would be rejected, so it is skipped until it can be signed. | code comment |
