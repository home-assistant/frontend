---
component: Icon
element: ha-icon
code:
  - src/components/ha-icon.ts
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

# Icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows an icon by name, like `mdi:home`, and loads its path.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Loads Material Design Icons, a few built-in brand logos, and icons from custom icon sets.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Renders nothing without an icon name.
- `state.2` An unknown prefix renders a legacy `iron-icon`, which the frontend doesn't provide.
- `state.3` Mismatch: legacy mode is only turned off for Material Design Icons. Changing from an unknown prefix to a custom icon set keeps rendering the legacy element.

**Behaviour** `[review]`

- `behaviour.1` Looks up an icon in memory, then in the browser database, then fetches the chunk that holds it. Fetched chunks are written to the browser database.
- `behaviour.2` A load that finishes after the icon name changed is ignored.
- `behaviour.3` A deprecated icon logs a warning, and a renamed one loads under its new name.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The icon is hidden from assistive technology, like `ha-svg-icon`.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-svg-icon` with the loaded path. It colours the icon with the current text colour.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                             | Reason                                                                                                 | By           |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------ |
| before record | A failed browser database read is ignored            | The database can be missing or never open (Firefox before 115 in private browsing, or storage blocked) | code comment |
| before record | A chunk that fails to load is removed from the cache | So the next attempt retries                                                                            | code comment |
