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
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Progress button

## 1. Requirements

### Purpose

`[review]`

A button for actions that take a moment and finish in place, like saving a setting, running a test or calling an action. It shows that the action is running, and then whether it worked.

### Scope

`[review]`

Wraps `ha-button`. Adds a loading state and a short success or error result.

### Out of scope

`[review]`

- Explaining why an action failed. The error state says that it failed, not why.

### Anatomy

`[review]`

1. **button**: an `ha-button` that fills the host.
2. **icon**: optional icon in the button's start slot.
3. **label**: the slot, or the label text when nothing is slotted.
4. **result icon**: a check or alert icon over the button, shown briefly after the action.
5. **spinner**: replaces the icon and label while the action runs.

### Statements

**Function** `[review]`

- `function.1` Shows a spinner while its action runs, then briefly whether the action succeeded or failed.

**Variants** `[review]`

- `variant.1` Size, variant and appearance are passed to `ha-button`.
- `variant.2` Size `xl` is not supported.
- `variant.3` It comes in the same appearances, variants and sizes as a regular button, so it fits in next to one.

**States** `[review]`

- `state.1` Progress: the button shows its spinner and the host takes no pointer input.
- `state.2` Success: the button turns to the success variant and shows a check icon.
- `state.3` Error: the button turns to the danger variant and shows an alert icon.
- `state.4` While in progress or showing a result, the appearance is always `accent`.
- `state.5` The result clears on its own after a short time.
- `state.6` Resting: looks and behaves like a regular button with the same appearance, variant and size.
- `state.7` Success and error: the result icon is white and covers the faded label.
- `state.8` Disabled: like a disabled regular button.
- `state.9` Hover, focus and pressed are those of the regular button.

**Behaviour** `[review]`

- `behaviour.1` The caller sets the result by calling the success or error method.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` While the result shows, the label is faded out rather than hidden, so the button keeps its accessible name.
- `accessibility.2` The success and error icons have no text alternative, so the result isn't announced.
- `accessibility.3` Tab moves focus to the button and away from it. A disabled button is skipped.
- `accessibility.4` Enter or Space selects the button. While in progress, they do nothing.
- `accessibility.5` The button is announced with its label.
- `accessibility.6` While in progress, the button is announced as busy.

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

`[review]`

**When to use**

- An action that takes a moment, where the result has nowhere else to show up, like **Test connection** or **Restart**.

**Use something else**

- An action that opens a dialog or moves to another page: a regular button (`src/components/ha-button.record.md`).
- Progress on its own: a spinner (`src/components/ha-spinner.record.md`).
- An error people need to read: an alert (`src/components/ha-alert.record.md`).

**Guidelines**

- Keep labels short, and say what happens: **Save**, **Restart**, **Test connection**. Avoid labels that could mean anything, like **OK**.
- When the action can fail with an error people need to read, show that error as well, for example in an alert.

## 5. Decision log

| Date          | Decision                                                           | Reason                                                                                                                           | By                           |
| ------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| before record | The start icon is sized in this component for `xs` and `s` buttons | The icon lives in this shadow root, so callers can't size it                                                                     | code comment                 |
| before record | The content is faded out under the result icon, not hidden         | So the button keeps its accessible name                                                                                          | code comment                 |
| before record | Migrated from the contributors site                                | [Progress button](https://contributors.home-assistant.io/design/components/progress-button/), contributors site commit `270b5a8` | contributors site            |
| 2026-12-08    | Size `xl` dropped                                                  | No style and no use. If a need comes up, it gets designed first.                                                                 | matthiasdebaat and wendevlin |
