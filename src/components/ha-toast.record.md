---
component: Toast
element: ha-toast
code:
  - src/components/ha-toast.ts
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

# Toast

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` toast with its own layout. Shown in the top layer as a popover when the browser supports it.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **message**: the main text.
2. **supporting text**: optional second line.
3. **action**: optional slotted action.
4. **dismiss**: optional slotted dismiss button.
5. **announcement**: a visually hidden status for assistive technologies.

### Statements

**Function** `[review]`

- `function.1` Shows a short message at the bottom of the screen and hides it after a timeout.
- `function.2` Reports why it closed: dismissed, action, timeout or from code.

**Variants** `[review]`

- `variant.1` Stacked: laid out in the flow instead of fixed, for use in a stack, and not shown as a popover.
- `variant.2` A timeout of zero keeps it open until it is closed.

**States** `[review]`

- `state.1` Hidden, showing and visible: it fades and slides in, and back out before it closes.
- `state.2` The message is bold when there is supporting text.

**Behaviour** `[review]`

- `behaviour.1` Showing it again while visible restarts the timeout.
- `behaviour.2` A move to another parent continues the timeout, or the show or hide that was running.
- `behaviour.3` It can be raised above other content at the bottom of the screen.
- `behaviour.4` On small screens it spans the safe width.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The text is announced through a polite status region while the toast is active. A separate announcement text can be given.
- `accessibility.2` The timeout doesn't pause on hover or focus.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own layout and transitions. No theme-facing custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                | Reason                                                  | By           |
| ------------- | ------------------------------------------------------- | ------------------------------------------------------- | ------------ |
| before record | The end of the dismiss timer is kept while disconnected | So the timeout continues after a move to another parent | code comment |
| before record | The last show or hide request is kept                   | To continue it after a move to another parent           | code comment |
