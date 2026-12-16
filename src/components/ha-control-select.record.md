---
component: Control select
element: ha-control-select
code:
  - src/components/ha-control-select.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Control select

## 1. Requirements

### Purpose

`[review]`

A control select is a row, or a column, of options where one is selected, like the speed of a fan or the mode of an alarm panel.

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[review]`

- A setting in a form or on a settings page. That is a select box, or a select for more options.

### Anatomy

`[review]`

1. **track** (the container): the rounded shape, the radio group with a tinted background.
2. **option**: an icon and an optional label.
3. **active part**: the selected option, filled with the colour.
4. **content**: the icon, the label, or both, in each option.

### Statements

**Function** `[review]`

- `function.1` Picks one option from a short row or column of options.

**Variants** `[review]`

- `variant.1` Horizontal (default) or vertical.
- `variant.2` Hide option label: shows only the icons.

**States** `[review]`

- `state.1` Selected: the option is filled with the select colour and its content turns to a contrasting colour.
- `state.2` Hover: the option is tinted.
- `state.3` Disabled: disabled colours, not-allowed cursor, clicks and keys are ignored.
- `state.4` Focus visible: a ring around the option.
- `state.5` Focus visible: the ring is in the colour of the control.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` In the horizontal layout an option label wraps to at most two lines.
- `content.2` Each option shows an icon, a label, or both.

**Accessibility** `[review]`

- `accessibility.1` The container has the radiogroup role, named by the label. Options have the radio role and `aria-checked`.
- `accessibility.2` Only the selected option, or the first one, is in the tab order.
- `accessibility.3` Arrow keys move focus between options and wrap around. Space or Enter selects the focused option.
- `accessibility.4` An option's name comes from its aria label or its label, also when the label is hidden. It is also set as `title`.
- `accessibility.5` Unlike a standard radio group, arrow keys don't select. This is on purpose, see the decision log.
- `accessibility.7` Mismatch: the container listens for focus and blur, but it has no tabindex and these events do not bubble, so those handlers do not run.
- `accessibility.8` A disabled control select keeps one option in the tab order.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders the options itself.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A handful of options that people switch between often, on a screen whose main job is to change the state of a device.
- A feature of a tile card.

**Use something else**

- Secondary settings of a device with more options, like the preset or swing mode of a thermostat: a select menu (`src/components/ha-control-select-menu.record.md`).
- A setting in a form or on a settings page, with a few options that need explaining: a select box (`src/components/ha-select-box.record.md`).
- A setting in a form or on a settings page, with more options: a select (`src/components/ha-select.record.md`).

**Guidelines**

- Give every control select a label that names the setting, like the speed of a fan. The label is what screen readers announce for the group.
- In a more-info dialog, stand it upright, with one option per step.

## 5. Decision log

| Date          | Decision                                                               | Reason                                                                                                                                                                                                     | By                |
| ------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | A radio group with no selection puts its first option in the tab order | So the group can still be reached with the keyboard                                                                                                                                                        | code comment      |
| before record | Options set a stacking context                                         | So Safari clips the background to the rounded corners                                                                                                                                                      | code comment      |
| before record | Migrated from the contributors site                                    | [Controls](https://contributors.home-assistant.io/design/components/controls/), contributors site commit `270b5a8`                                                                                         | contributors site |
| 2026-12-08    | Arrow keys only move focus, on purpose                                 | Selecting sends a command to the device right away. Selecting on every arrow key would run a fan through all its speeds or change an alarm mode on the way. [More](#arrow-keys-only-move-focus-on-purpose) | matthiasdebaat    |

### Arrow keys only move focus, on purpose

- **Why:** selecting sends a command to the device right away. Selecting on every arrow key would run a fan through all its speeds or change an alarm mode on the way.
- **Considered:** arrow keys select, like a standard radio group.
- **Gave up:** screen reader users don't get the behaviour they expect from a radio group.
- **Reopen when:** a device control can show a choice before sending the command.
