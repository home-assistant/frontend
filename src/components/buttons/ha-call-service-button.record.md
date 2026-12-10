---
component: Call service button
element: ha-call-service-button
code:
  - src/components/buttons/ha-call-service-button.ts
figma: "[open]"
related:
  - src/components/buttons/ha-progress-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Call service button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-progress-button`. Calls a Home Assistant service when pressed.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Calls the given service with its data and target through the API context when pressed.

**Variants** `[review]`

- `variant.1` Appearance is passed to the progress button. The default is `plain`.

**States** `[review]`

- `state.1` While the call runs, the progress button shows its loading state.
- `state.2` After the call, the progress button shows success or error.

**Behaviour** `[review]`

- `behaviour.1` With a confirmation text, a confirmation dialog opens first, and the service is only called after confirming.
- `behaviour.2` Fires `hass-service-called` after every call, with whether it succeeded.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the inner `ha-progress-button` gets `tabindex="0"` while the `ha-button` inside it is focusable too, so keyboard users can meet two tab stops for one button.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-progress-button` and passes its slot through. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
