---
component: Person badge
element: ha-person-badge
code:
  - src/components/user/ha-person-badge.ts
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

# Person badge

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows a person's picture, or their initials.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows a person as a picture or as initials.

**Variants**

`[open]`

**States** `[review]`

- `state.1` With a picture and a connection, the picture shows. Otherwise the initials show.
- `state.2` Initials longer than two letters use a smaller font.
- `state.3` Renders nothing without a person.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The picture is a background image, so it has no text alternative. The initials are plain text.

**Integration** `[review]`

- `integration.1` Gets the connection from context, to build the picture URL.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with its own styles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
