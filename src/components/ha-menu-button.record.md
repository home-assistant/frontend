---
component: Menu button
element: ha-menu-button
code:
  - src/components/ha-menu-button.ts
figma: "[open]"
related:
  - src/components/ha-icon-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Menu button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. An `ha-icon-button` that toggles the sidebar.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Fires `hass-toggle-menu` when clicked.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Only shown when not in kiosk mode, when the app doesn't have an external sidebar, and when the viewport is narrow or the sidebar is set to always hidden.
- `state.2` Notifications: a dot shows on the button while there are persistent notifications.
- `state.3` `[open]` Settings attention also shows the dot when the sidebar badges Settings for updates or repairs.

**Behaviour** `[review]`

- `behaviour.1` Subscribes to persistent notifications only while the button is shown and connected.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The button label is localised.
- `accessibility.2` The notification dot isn't part of the button's accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-icon-button` and reads the connection, UI, config and viewport from context.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
