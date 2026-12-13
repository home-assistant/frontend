---
component: Sidebar
element: ha-sidebar
code:
  - src/components/ha-sidebar.ts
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

# Sidebar

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement` with `SubscribeMixin` and `ScrollableFadeMixin`. The app's main navigation.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **menu**: the header with a toggle button and the title.
2. **panels**: the scrolling list of panels, in the `main-navigation` slot.
3. **fixed items**: settings, notifications and the user, in the `fixed-navigation` slot.
4. **badges**: counts on settings and notifications.
5. **tooltips**: the item names, when the sidebar is collapsed.

### Statements

**Function** `[review]`

- `function.1` Shows the panels in the user's order, without hidden panels. The default panel always shows.
- `function.2` Holding the header opens the dialog to edit the sidebar.
- `function.3` The toggle button fires `hass-toggle-menu`. Notifications fires `hass-show-notifications`.
- `function.4` Admins get settings with a badge for updates, repairs and a pending restart or reboot, which counts as one. Others get the companion app settings when the app has them.
- `function.5` The badge colour follows the highest severity present: error or critical repair (red), warning repair (yellow), update or restart or reboot required (blue). The count is always the total. Others get the companion app settings when the app has them.

**Variants** `[review]`

- `variant.1` Expanded: shows names next to icons.
- `variant.2` Narrow: no toggle button, and the expanded sidebar fills the width.

**States** `[review]`

- `state.1` Loading: a spinner fades in until the panel order is known.
- `state.2` Selected: the item for the current page.

**Behaviour** `[review]`

- `behaviour.1` Without a stored order, dashboards come first, then built-in panels in a fixed order, then the rest by name.
- `behaviour.2` Tooltips are only shown when not always expanded, and not on mobile.
- `behaviour.3` The update count is recalculated at most every few seconds.
- `behaviour.4` Transitions are cut short when reduced motion is asked for.

**Content** `[review]`

- `content.1` The title defaults to "Home Assistant".
- `content.2` Item names are localised.

**Accessibility** `[review]`

- `accessibility.1` The toggle button has a localised label.
- `accessibility.2` The settings item has a visually hidden description with the count and the highest severity.

**Integration** `[review]`

- `integration.1` Uses the action handler directive from `src/panels/lovelace/`.
- `integration.2` Uses the legacy `hass` property instead of context.
- `integration.3` Reads the panel order from user data, with older `localStorage` values as fallback.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `SubscribeMixin` and `ScrollableFadeMixin`, built from `ha-list-nav` and `ha-list-item-button`. Also exports `computePanels`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                  | Reason                                                                          | By           |
| ------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------ |
| before record | Panel order and hidden panels fall back to `localStorage` | Older versions stored them there                                                | code comment |
| before record | The user badge has a fixed size                           | So the avatar keeps clear of the row edges and is centred in the collapsed item | code comment |
