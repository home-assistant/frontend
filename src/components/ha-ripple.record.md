---
component: Ripple
element: ha-ripple
code:
  - src/components/ha-ripple.ts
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

# Ripple

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Hover and press feedback laid over a control. Attaches to its parent element, or to the element named by `for`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **hover**: a layer that tints the control while hovered.
2. **press**: a soft-edged circle that grows from the press point to cover the control.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Hovered: only for mouse and pen.
- `state.2` Pressed: shown for at least a short minimum time, even for a quick tap.
- `state.3` Disabled: the ripple is hidden and ignores input.

**Behaviour** `[review]`

- `behaviour.1` On touch, the press only shows after a short delay, so scrolling or swiping doesn't show it.
- `behaviour.2` A click from the keyboard shows a press from the centre.
- `behaviour.3` A mouse or pen press that moves off the control hides until it comes back while still held.
- `behaviour.4` A touch long press keeps the press shown while the context menu opens, for example for a hold action.
- `behaviour.5` Only the primary pointer counts.
- `behaviour.6` When reduced motion is asked for, the press only fades and doesn't grow.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The ripple is `aria-hidden`.
- `accessibility.2` It is hidden in forced colours mode.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that listens to pointer, click, context menu and touch events on its control.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                     | Reason                                                                                                                            | By           |
| ------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | It also listens to `touchend`                                                | Controls that use the action handler prevent the click that would otherwise end the press                                         | code comment |
| before record | The ripple sets `aria-hidden` on itself                                      | This stops VoiceOver from grouping it with sibling content                                                                        | code comment |
| before record | A touch long press doesn't end the press on `contextmenu`                    | The context menu opens while the press continues, for example for a hold action, and `touchend` or `pointercancel` end it instead | code comment |
| before record | A press released off the control ends when the pointer comes back            | No click follows in that case                                                                                                     | code comment |
| before record | A mouse or pen press that leaves the control is only hidden                  | It still clicks if it is released back on the control                                                                             | code comment |
| before record | Touch presses wait before showing                                            | So a scroll or swipe doesn't show a press                                                                                         | code comment |
| before record | Measured sizes are divided by the CSS zoom                                   | The sizes set afterwards get zoomed again                                                                                         | code comment |
| before record | A press that ends during the minimum time checks whether a new press started | A new press owns the pressed state                                                                                                | code comment |
