---
component: Action result
element: ha-action-result
code:
  - src/components/ha-action-result.ts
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

# Action result

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that wraps the content of an action trigger, for example an `ha-control-button`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **content**: the slotted trigger content, faded out while an indicator shows.
2. **indicator**: an overlay with a spinner, or a success or error icon.

### Statements

**Function** `[review]`

- `function.1` Runs a promise and shows its progress and result in place of the trigger content.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Running: the content stays until the action takes longer than a short delay, then a spinner replaces it.
- `state.2` Success: a check icon replaces the content for a short time.
- `state.3` Error: an alert icon replaces the content for a short time.
- `state.4` The result icon lands with a small overshoot animation.

**Behaviour** `[review]`

- `behaviour.1` Starting a new run clears the previous result.
- `behaviour.2` Disconnecting clears the spinner and the result.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The success and error icons have no text alternative, and the result isn't announced.

**Integration** `[review]`

- `integration.1` The host has no box of its own, so it takes the layout of the slot it sits in.
- `integration.2` The indicator is placed absolutely, so it covers the nearest positioned ancestor.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders a slot, an `ha-spinner` and an `ha-svg-icon`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                      | Reason                                                                                                             | By           |
| ------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------ |
| before record | The result shows for the same time as in `ha-progress-button` | The two are kept in sync                                                                                           | code comment |
| before record | The spinner only shows after a short delay                    | Fast actions go straight to their result without a flash                                                           | code comment |
| before record | The host has no box of its own                                | So it inherits the layout of the slot it sits in. A `::slotted()` rule in the host component can still override it | code comment |
| before record | The result icon overshoots when it appears                    | So the icon lands with a small pop                                                                                 | code comment |
