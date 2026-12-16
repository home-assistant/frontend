---
component: Switch
element: ha-switch
code:
  - src/components/ha-switch.ts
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

# Switch

## 1. Requirements

### Purpose

`[review]`

A switch turns a single setting on or off, like starting an app on boot or enabling automatic updates. People should be able to read the state from the switch alone.

### Scope

`[review]`

Built on the Web Awesome switch, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[review]`

- A choice between options that are not on and off.
- Picking several items from a list.
- Running an action.
- Controlling a device on a dashboard or in the more-info dialog.

### Anatomy

`[review]`

1. **track**: the rounded background that shows whether the switch is on.
2. **thumb**: the circle that moves to the end when the switch is on, and back to the start when it is off.
3. **label**: optional text next to the switch. Hidden when the switch has no content.
4. **hint**: optional help text below the switch.

### Statements

**Function** `[review]`

- `function.1` Turns a single setting on or off.

**Variants** `[review]`

- `variant.1` The switch has no variants.
- `variant.2` Without a label: the switch sits at the end of a settings row, with the name of the setting and a short description on the other side. The row does the labelling.
- `variant.3` With a label: the label is the content of the switch. Selecting the label toggles the switch too.

**States** `[review]`

- `state.1` Checked: the track and thumb use the primary fill.
- `state.2` Hover and keyboard focus use the same hover colours.
- `state.3` Focus: a focus ring around the track, not the thumb.
- `state.4` Disabled: only the control is dimmed and the label uses the disabled text colour.
- `state.5` Required: a marker after the label.
- `state.7` Off: the thumb sits at the start of the track, and the track has a quiet fill.
- `state.8` On: the thumb sits at the end of the track.
- `state.9` Required: the switch must be on for the form to be valid.

**Behaviour** `[review]`

- `behaviour.1` Haptic: vibrates lightly on change. Only for switches whose new value applies right away, not when a save is needed.
- `behaviour.2` The thumb slides from one end of the track to the other.
- `behaviour.3` In a right-to-left language, on and off are mirrored: on is at the left.

**Content** `[review]`

- `content.1` A label that wraps to more lines grows the host.

**Accessibility** `[review]`

- `accessibility.1` The touch target is larger than the visible switch.
- `accessibility.2` Tab moves focus to the switch and away from it. A disabled switch is skipped.
- `accessibility.3` Space toggles the switch.
- `accessibility.4` Arrow right turns the switch on and Arrow left turns it off. In a right-to-left language, it is the other way round.
- `accessibility.5` The focus ring only shows for keyboard focus.
- `accessibility.6` A screen reader announces a switch, its label, and whether it is on or off.
- `accessibility.7` The hint is read as the description of the switch.
- `accessibility.8` A switch without a label of its own, like one at the end of a settings row, has no name unless one is given in code.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome switch and maps its variables to Home Assistant tokens for size, colours and the required marker.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A setting with two states: on and off.
- A setting that applies right away, which is how most switches in Home Assistant work.

**Use something else**

- A choice between options that are not on and off: a select box (`src/components/ha-select-box.record.md`) or another selection component.
- Picking several items from a list: checkboxes (`src/components/ha-checkbox.record.md`).
- Running an action, like restarting something: a button (`src/components/ha-button.record.md`).
- Controlling a device on a dashboard or in the more-info dialog: the larger control switch (`src/components/ha-control-switch.record.md`).
- A switch in a form from a schema: the boolean selector (`src/components/ha-selector/ha-selector-boolean.record.md`), which shows a switch.

**Guidelines**

- Make sure the setting makes sense as on or off.
- A switch suggests the change happens right away. If the change only takes effect after a **Save**, make that clear, for example by keeping the switch in a form with an obvious save button.
- Give a switch without a label of its own a name in code, so screen readers can announce it.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                         | By                |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | The label has a minimum height      | So a wrapping or multi-line label grows the host                                                               | code comment      |
| before record | Disabled dims only the control      | So a slotted label stays legible                                                                               | code comment      |
| before record | Migrated from the contributors site | [Switch](https://contributors.home-assistant.io/design/components/switch/), contributors site commit `270b5a8` | contributors site |
| 2026-12-05    | JSDoc corrected to match the code   | Mismatch fixed in the JSDoc: `state.6` removed                                                                 | matthiasdebaat    |
