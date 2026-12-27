---
component: Timer list
element: ha-timer-list
code:
  - src/components/timer-list/ha-timer-list.ts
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

# Timer list

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Lists the running, paused and finished timers of a timer list entity, with controls for each.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **create button**: opens a dialog to add a timer. At the top, or at the end.
2. **timer row**: time left, name, add a minute button, pause or resume button and cancel or remove button.
3. **progress bar**: below each row, showing the time left.
4. **empty text**: shown when there are no timers or the entity is unavailable.

### Statements

**Function** `[review]`

- `function.1` Shows live timers from the server and lets the user create, pause, resume, extend, cancel and remove them.
- `function.2` Each control only shows when the entity supports it.

**Variants** `[review]`

- `variant.1` Hide create: no create button.
- `variant.2` Create at end: the create button sits below the list instead of above.

**States** `[review]`

- `state.1` Paused: the time left is muted and the name says it is paused.
- `state.2` Finished: the time left uses the error colour, the name says it is finished, and only remove is offered.
- `state.3` Unavailable: shows a localised unavailable text and disables the create button.
- `state.4` Renders nothing without an entity.

**Behaviour** `[review]`

- `behaviour.1` Subscribes to the entity's timers and resubscribes when the entity changes or comes back.
- `behaviour.2` Updates every second while a timer is running or a finished timer is still visible.
- `behaviour.3` Timers are sorted, and finished timers are hidden after a while.
- `behaviour.4` A timer without a name is named after its duration.

**Content** `[review]`

- `content.1` All labels are localised. The add a minute button has a short label and a longer `title`.

**Accessibility** `[review]`

- `accessibility.1` Timers are a list.
- `accessibility.2` The icon buttons have localised names, but they don't name the timer.
- `accessibility.3` Each progress bar is labelled with the timer's name.

**Integration** `[review]`

- `integration.1` Gets entity state, localisation, the connection and the API from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-button`, `ha-icon-button` and `ha-progress-bar`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                             | Reason                                                                            | By           |
| ------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------- | ------------ |
| before record | The subscription is updated after render             | The entity state for a new entity ID is only current after the update.            | code comment |
| before record | It doesn't subscribe while the entity is unavailable | The backend refuses that, and drops the subscription when the entity is reloaded. | code comment |
| before record | Nothing is done in an update after removal           | An update queued before the element was removed still runs.                       | code comment |
| before record | Finished timers keep the tick running                | So they hide when their time is up.                                               | code comment |
