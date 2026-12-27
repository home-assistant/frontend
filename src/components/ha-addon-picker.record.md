---
component: App picker
element: ha-addon-picker
code:
  - src/components/ha-addon-picker.ts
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

# App picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders `ha-generic-picker` with the installed apps from the Supervisor.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Picks one installed app. Each row shows the app icon, name and slug.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Shows nothing until the apps are loaded.
- `state.2` Shows an error alert when the Supervisor isn't loaded or the apps can't be fetched.

**Behaviour** `[review]`

- `behaviour.1` Searches the name, slug, description and repository.
- `behaviour.2` Fires its change events on the next task, not right away.

**Content** `[review]`

- `content.1` Only apps that are installed are listed.
- `content.2` Mismatch: the selected value shows the English "Unknown" when the app isn't in the list.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Needs the Supervisor (`hassio`) integration.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker`, `ha-combo-box-item` rows and `ha-app-icon`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
