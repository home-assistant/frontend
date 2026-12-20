---
component: Entity toggle
element: ha-entity-toggle
code:
  - src/components/entity/ha-entity-toggle.ts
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

# Entity toggle

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Turns an entity on or off with a switch, or with two buttons when its state can't be trusted.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **switch**: an `ha-switch`, with an optional label.
2. **off and on buttons**: two icon buttons, used instead of the switch for assumed or unknown states.

### Statements

**Function** `[review]`

- `function.1` Calls the turn on or turn off action for the entity. Groups use the general `homeassistant` actions.

**Variants** `[review]`

- `variant.1` Switch: the default.
- `variant.2` Two buttons: when the entity has an assumed state or its state is unknown.

**States** `[review]`

- `state.1` On: any state that isn't an off state, unavailable or unknown.
- `state.2` Unavailable: the switch or buttons are disabled.
- `state.3` No entity: a disabled switch.
- `state.4` In the two buttons variant, the button that matches the current state is highlighted. Neither is highlighted while the state is unknown.

**Behaviour** `[review]`

- `behaviour.1` The switch changes straight away, before the server answers.
- `behaviour.2` If the entity doesn't change within a short time, the switch goes back to the entity's state.
- `behaviour.3` Gives light haptic feedback when used.
- `behaviour.4` Clicks on the component don't reach the parent.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The switch and buttons have localised accessible names that include the entity name.
- `accessibility.2` Mismatch: the disabled switch shown without an entity has no accessible name.

**Integration** `[review]`

- `integration.1` Gets the API, formatters and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-switch` or two `ha-icon-button` elements.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                  | Reason                                                                                         | By           |
| ------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------ |
| before record | The switch is set back to the entity's state after a call | The call might not change the entity. Without a state change nothing would re-sync the switch. | code comment |
