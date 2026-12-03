---
component: App icon
element: ha-app-icon
code:
  - src/components/ha-app-icon.ts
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

# App icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that shows the icon image of a Supervisor app.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **image**: the app icon from the Supervisor.
2. **fallback**: the default slot, shown when there is no image.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` No image: without a slug, when the app has no icon, or when the image fails to load, the slot shows instead.
- `state.2` Loading can be eager (default) or lazy.

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The image `alt` is empty by default, so it is decorative unless a text is given.

**Integration** `[review]`

- `integration.1` Loads the image from the Supervisor without a referrer.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders an `img` or a slot.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
