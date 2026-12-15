---
component: Control select menu
element: ha-control-select-menu
code:
  - src/components/ha-control-select-menu.ts
figma: "[open]"
related:
  - src/components/ha-dropdown.record.md
  - src/components/ha-dropdown-item.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Control select menu

## 1. Requirements

### Purpose

`[review]`

The select menu is a button that shows a setting and its current value. Selecting it opens a menu with the options.

### Scope

`[review]`

Built on `ha-dropdown` and `ha-dropdown-item`.

### Out of scope

`[review]`

- A setting in a form or on a settings page. That is a select.
- A list of actions.

### Anatomy

`[review]`

1. **container** (the trigger): the rounded button with a tinted background. A native button with the icon, label, value and optional arrow.
2. **icon**: the selected option's icon, or a custom icon. Otherwise the icon the caller puts in the icon slot, as a default icon for the setting. The component has no default icon of its own: without one, there is no icon.
3. **label**: the name of the setting, in small text, above the value.
4. **value**: the selected option's label.
5. **arrow**: optional menu-down icon.
6. **menu**: the dropdown with one item per option.

### Statements

**Function** `[review]`

- `function.1` Shows the selected option and opens a menu of options.

**Variants** `[review]`

- `variant.1` Show arrow: adds a menu-down icon at the end.
- `variant.2` Hide label: the label is visually hidden.
- `variant.3` Label and value (default): the label names the setting, and the value below it shows the current choice.

**States** `[review]`

- `state.1` Disabled: only the trigger is rendered, without the dropdown, in disabled colours.
- `state.2` No value: the label is shown at full size.
- `state.3` Selected: the matching menu item is marked selected.
- `state.4` Focus visible: a ring around the trigger.
- `state.5` Mismatch: `required` adds a `select-required` class, but no style uses it.
- `state.6` Hover: the tint of the background changes to a darker neutral colour.
- `state.7` Focus visible: the ring is in the secondary text colour.

**Behaviour** `[review]`

- `behaviour.1` The menu is at least as wide as the trigger.
- `behaviour.2` The component does not change its value or fire its own change event. The caller listens to the dropdown's select event.
- `behaviour.3` Selecting the button opens the menu below it.

**Content** `[review]`

- `content.1` Long labels and values are cut off with an ellipsis.

**Accessibility** `[review]`

- `accessibility.1` A visually hidden label stays part of the trigger's accessible name.
- `accessibility.2` Tab moves focus to the button. A disabled select menu is skipped.
- `accessibility.3` The menu follows the keyboard behaviour of the dropdown (`src/components/ha-dropdown.record.md`).
- `accessibility.4` The button is announced with its label and value, as a button that opens a menu.
- `accessibility.5` The options are announced as menu items.

**Integration** `[review]`

- `integration.1` In the more-info dialogs, it sits below the main control, for the secondary settings of a device, like the preset of a fan or the swing mode of a thermostat. Several sit next to each other in a row.
- `integration.2` In the features of the tile card, it is the dropdown style of a mode feature, and spans the full width of the card.
- `integration.3` The more-info dialogs disable it while the entity is unavailable.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-dropdown` with a native trigger button.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A setting of a device with more options than fit in a row.
- A setting people change less often.

**Use something else**

- A handful of options that people switch between all the time: a control select (`src/components/ha-control-select.record.md`), which shows all options at once.
- Forms and settings: a select (`src/components/ha-select.record.md`).
- A list of actions: a dropdown (`src/components/ha-dropdown.record.md`).

**Guidelines**

- Keep the label and the value short. Long text gets cut off in a narrow button.
- Only hide the label where the surroundings already name the setting, like the tile card does. There, show the arrow, so it is clear the button opens a menu.
- Set the new value from the page, usually after the entity has changed.

## 5. Decision log

| Date          | Decision                                                                                                       | Reason                                                                                                                   | By                        |
| ------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| before record | The trigger sets a stacking context                                                                            | So Safari clips the background to the rounded corners                                                                    | code comment              |
| before record | Migrated from the contributors site                                                                            | [Select menu](https://contributors.home-assistant.io/design/components/select-menu/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | With hide label, the label is hidden visually but stays part of the accessible name, as `accessibility.1` says | Design review of #56520: the code is the source of truth                                                                 | Matthias (matthiasdebaat) |
