---
component: Spinner
element: ha-spinner
code:
  - src/components/ha-spinner.ts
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

# Spinner

## 1. Requirements

### Purpose

`[review]`

A spinner shows that something is loading or in progress when it isn't known how long it will take, like loading data, connecting to a device or running an action.

### Scope

`[review]`

Built on `HacSpinner` from the in-repo package `@home-assistant/components` (`packages/components/src/components/spinner/`).

### Out of scope

`[review]`

- An action started from a button. That is the loading state of the button, or a progress button.
- A level against a known maximum. That is a bar.
- Loading that failed. That is an alert.

### Anatomy

`[review]`

1. **spinner**: the circle.
2. **track**: the full ring behind the indicator.
3. **indicator**: the arc that grows, shrinks and turns around the track.

### Statements

**Function** `[review]`

- `function.1` Shows that a task of unknown length is in progress.

**Variants** `[review]`

- `variant.1` Size: `tiny`, `small`, `medium`, `large`. Without a size it matches `medium`.

**States** `[review]`

- `state.1` With reduced motion, the spinner doesn't animate.
- `state.2` In forced colours mode, the track and arc use system colours, so they stay apart.
- `state.3` The spinner has one state: it keeps turning until it is removed. It has no hover, focus or pressed state.

**Behaviour** `[review]`

- `behaviour.1` The whole spinner turns, while the indicator grows and shrinks at a faster pace.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Exposed as an indeterminate progress bar.
- `accessibility.2` The accessible name is the accessible label, or the translated "Loading" when it isn't set.
- `accessibility.3` `aria-hidden` on the host is passed on to the progress bar.
- `accessibility.4` The spinner can't be focused and has no keyboard interaction.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HacSpinner` and only replaces the default name with the translated `ui.common.loading`.
- Theme-facing custom properties are public API. The older spinner variables still work for now.

## 4. Usage

`[review]`

**When to use**

- Waiting for something without a known duration.
- Prefer a skeleton when the layout of what's loading is known. A spinner is fine when the shape is unknown, or when a skeleton isn't practical.

**Use something else**

- An action started from a button: the loading state of a button (`src/components/ha-button.record.md`), or a progress button (`src/components/buttons/ha-progress-button.record.md`). The feedback then stays on the thing people selected.
- A level against a known maximum: a bar (`src/components/ha-bar.record.md`).
- Loading that failed: an alert (`src/components/ha-alert.record.md`) that says what went wrong, in place of the spinner.

**Guidelines**

- Show the spinner where the result will appear, so people know what they are waiting for.
- Pick the size that fits the space it is waiting to fill.
- Show the loading state on the button that started the action. Don't put a separate spinner next to the button.
- Don't leave a spinner running forever. If loading fails, replace it with an alert.

## 5. Decision log

| Date          | Decision                                                                         | Reason                                                                                                           | By                        |
| ------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------- |
| before record | `aria-hidden` is passed on to the progress bar (`hac-spinner.ts`)                | In Chromium, `aria-hidden` on the host alone doesn't keep the label out of a parent's name                       | code comment              |
| before record | The older spinner and theme variables are read as fallbacks (`hac-spinner.ts`)   | So existing themes and callers keep working                                                                      | code comment              |
| before record | The variables inherited from `wa-spinner` are set on the host (`hac-spinner.ts`) | A rule on the element still overrides them, but a value from an ancestor doesn't leak in                         | code comment              |
| before record | System colours for track and arc in forced colours mode (`hac-spinner.ts`)       | To keep the track and the arc apart                                                                              | code comment              |
| before record | The `base` part is kept next to `spinner` (`hac-spinner.ts`)                     | For styles written for the old `ha-spinner`. Temporary                                                           | code comment              |
| before record | Migrated from the contributors site                                              | [Spinner](https://contributors.home-assistant.io/design/components/spinner/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | With reduced motion, the animation stops, as `state.1` says                      | Design review of #56520: the code is the source of truth                                                         | Matthias (matthiasdebaat) |
