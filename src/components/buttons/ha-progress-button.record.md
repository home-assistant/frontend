---
component: Progress button
element: ha-progress-button
code:
  - src/components/buttons/ha-progress-button.ts
figma: "[open]"
related:
  - src/components/ha-button.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Progress button

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-button`. Adds a loading state and a short success or error result.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **button**: an `ha-button` that fills the host.
2. **icon**: optional icon in the button's start slot.
3. **label**: the slot, or the label text when nothing is slotted.
4. **result icon**: a check or alert icon over the button, shown briefly after the action.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Size, variant and appearance are passed to `ha-button`.
- `variant.2` Mismatch: the size type allows `xl`, but `ha-button` has no style for it.

**States** `[review]`

- `state.1` Progress: the button shows its spinner and the host takes no pointer input.
- `state.2` Success: the button turns to the success variant and shows a check icon.
- `state.3` Error: the button turns to the danger variant and shows an alert icon.
- `state.4` While in progress or showing a result, the appearance is always `accent`.
- `state.5` The result clears on its own after a short time.

**Behaviour** `[review]`

- `behaviour.1` The caller sets the result by calling the success or error method.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` While the result shows, the label is faded out rather than hidden, so the button keeps its accessible name.
- `accessibility.2` The success and error icons have no text alternative, so the result isn't announced.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-button` and a result layer over it. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                           | Reason                                                       | By           |
| ------------- | ------------------------------------------------------------------ | ------------------------------------------------------------ | ------------ |
| before record | The start icon is sized in this component for `xs` and `s` buttons | The icon lives in this shadow root, so callers can't size it | code comment |
| before record | The content is faded out under the result icon, not hidden         | So the button keeps its accessible name                      | code comment |
