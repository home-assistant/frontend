---
component: Control button
element: ha-control-button
code:
  - src/components/ha-control-button.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Control button

## 1. Requirements

### Purpose

`[review]`

A control button is a square button with an icon, for a single action on a device, like **Open**, **Stop** or **Lock**. It belongs to the control family: large, touch-friendly controls for operating a device by hand, with a finger as much as with a mouse. It is the building block for rows of actions, like the open, stop and close buttons of a cover.

### Scope

`[review]`

Built on `LitElement`. Renders a native `<button>`.

### Out of scope

`[review]`

- Forms and settings.

### Anatomy

`[review]`

1. **track**: the rounded shape, a native button with a tinted background layer.
2. **content**: the default slot, usually an icon or short text.
3. **ripple**: an `ha-ripple` for press feedback.

### Statements

**Function** `[review]`

- `function.1` Starts a single action on a device when selected.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled: no interaction, disabled colours and a not-allowed cursor. The ripple is turned off.
- `state.2` Focus visible: a ring around the button.
- `state.3` Focus visible: the ring is in the secondary text colour.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Slotted content does not receive pointer events.

**Accessibility** `[review]`

- `accessibility.1` The label is set as both `aria-label` and `title` on the inner button.
- `accessibility.2` Tab moves focus to the button. Enter or Space selects it.
- `accessibility.3` The button is announced as a button, by its label.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders a native button and `ha-ripple`.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A single action on a device, like **Open**, **Stop** or **Lock**, on a screen whose main job is to change the state of that device.
- A feature of a tile card.

**Use something else**

- Forms and settings: a button (`src/components/ha-button.record.md`). A control button in a settings form looks out of place, and takes far more room than it needs.

**Guidelines**

- Give every control button a label that names its action, like **Open** or **Stop**. The label is what screen readers announce.
- Put control buttons in a row or a column with a control button group (`src/components/ha-control-button-group.record.md`).

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                             | By                |
| ------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------- |
| before record | The button sets a stacking context  | So Safari clips the background to the rounded corners                                                              | code comment      |
| before record | Migrated from the contributors site | [Controls](https://contributors.home-assistant.io/design/components/controls/), contributors site commit `270b5a8` | contributors site |
