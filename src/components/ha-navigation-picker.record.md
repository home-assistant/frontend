---
component: Navigation picker
element: ha-navigation-picker
code:
  - src/components/ha-navigation-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Navigation picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Wraps `ha-generic-picker` with the paths the app can navigate to.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Offers dashboards, dashboard views, apps and other routes such as settings pages, in sections.
- `function.2` With a context entity or area, it also offers related device pages, area views and area settings.
- `function.3` Allows a custom path.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Loading: until the items are fetched. The value isn't shown while loading.

**Behaviour** `[review]`

- `behaviour.1` Section filter chips let the user show one section. The related and apps sections only show when they have items.
- `behaviour.2` Search is fuzzy, per section.
- `behaviour.3` Items are sorted by label, with related items in a fixed order: area view, area settings, devices.
- `behaviour.4` Paths can be excluded.
- `behaviour.5` Fires `value-changed` that doesn't bubble and isn't composed.

**Content** `[review]`

- `content.1` Each row shows the integration's icon, the item's icon or an icon path, the name and the path.
- `content.2` Section names and the custom path label are localised.
- `content.3` The label is shown as the picker's placeholder.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Imports from dashboard code in `src/panels/`: the dashboard panel list, the area path helper and the action editor's context type.
- `integration.2` Fetches dashboard configs, config entries and, with the Supervisor, app panels.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that builds the items from context and the API, and renders `ha-generic-picker` with its own row and value renderers.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                    | Reason                                     | By           |
| ------------- | ------------------------------------------- | ------------------------------------------ | ------------ |
| before record | App panels are skipped in the panel list    | They come from the app panel fetch instead | code comment |
| before record | Errors from the app panel fetch are ignored | The Supervisor may not be available        | code comment |
