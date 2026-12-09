---
component: Automation condition live test
element: ha-automation-condition-live-test
code:
  - src/components/automation/ha-automation-condition-live-test.ts
figma: "[open]"
related:
  - src/components/automation/ha-automation-row-live-test.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Automation condition live test

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Wraps slotted content and adds an `ha-automation-row-live-test` indicator that shows whether a condition passes right now.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **content**: the default slot, the element the indicator sits on.
2. **indicator**: an `ha-automation-row-live-test` with the current result.
3. **tooltip**: an `ha-tooltip` with a message about the result, shown when there is a message.

### Statements

**Function** `[review]`

- `function.1` Subscribes to the condition on the server and shows the live result: pass, fail, invalid or unknown.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Unknown: before a result arrives, when there is no condition, or when the subscription fails.
- `state.2` Invalid: when a state or numeric state condition has a malformed entity reference, or when the server answers that the condition has an invalid format.

**Behaviour** `[review]`

- `behaviour.1` Subscribes when it is connected and unsubscribes when it is disconnected.
- `behaviour.2` When the condition changes, the result resets to unknown and it subscribes again after a short debounce if the entity references pass the local check.

**Content** `[review]`

- `content.1` The indicator label and the tooltip message are localised.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Gets the localise function and the server connection from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-automation-row-live-test` and `ha-tooltip`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
