---
component: Push notifications toggle
element: ha-push-notifications-toggle
code:
  - src/components/ha-push-notifications-toggle.ts
figma: "[open]"
related:
  - src/components/ha-switch.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Push notifications toggle

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. An `ha-switch` that subscribes this browser to push notifications.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Turning it on asks for a device name in a prompt dialog, subscribes the browser and registers it with the `notify.html5` API.
- `function.2` Turning it off unregisters the subscription and unsubscribes the browser.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Checked when the browser already has a push subscription.
- `state.2` Disabled while it checks the subscription, and stays disabled when that check fails.
- `state.3` Cancelling the name prompt turns the switch off again.

**Behaviour** `[review]`

- `behaviour.1` Only works where service workers and push are available, and on HTTPS or localhost.
- `behaviour.2` Errors are shown through `hass-notification` and the switch goes back to its previous state.

**Content** `[review]`

- `content.1` The prompt text is localised with keys from the profile page.
- `content.2` Mismatch: the error messages fall back to hard-coded English when the error has no message.

**Accessibility** `[review]`

- `accessibility.1` The accessible label is passed to the switch.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-switch`. Also exports `pushSupported`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                      | Reason                                                                  | By           |
| ------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------ |
| before record | The switch stays disabled when the service worker check fails | Loading isn't turned off, so the switch can't be used                   | code comment |
| before record | The change handler returns early when push isn't supported    | Safari fired it on page load, which caused a loop that crashed the page | code comment |
