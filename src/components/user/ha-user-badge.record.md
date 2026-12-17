---
component: User badge
element: ha-user-badge
code:
  - src/components/user/ha-user-badge.ts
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

# User badge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows a user's picture, taken from their person entity, or their initials.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows a user as the picture of the person linked to them, or as initials.

**Variants**

`[open]`

**States** `[review]`

- `state.1` With a linked person picture and a connection, the picture shows. Otherwise the initials show.
- `state.2` Initials longer than two letters use a smaller font.
- `state.3` Renders nothing without a user.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The picture is a background image, so it has no text alternative. The initials are plain text.

**Integration** `[review]`

- `integration.1` Gets the connection, the entity list and person states from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own styles. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
