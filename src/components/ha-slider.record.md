---
component: Slider
element: ha-slider
code:
  - src/components/ha-slider.ts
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

# Slider

## 1. Requirements

### Purpose

`[review]`

A slider lets people pick a number from a range by dragging. People see right away where the value sits between the minimum and the maximum, and can change it with a single drag. It is for settings, forms and compact rows.

### Scope

`[review]`

Built on the Web Awesome slider, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[review]`

- A value without a clear minimum and maximum, or one that people need to enter exactly.
- Controlling a device on a dashboard or in the more-info dialog.

### Anatomy

`[review]`

1. **label**: optional, above the slider.
2. **track**: the full range, from minimum to maximum.
3. **indicator**: the filled part of the track, up to the value.
4. **markers**: optional, a dot for each step on the track.
5. **thumb**: the circle people drag, at the current value.
6. **tooltip**: shows the current value above the thumb while people drag or focus the slider.
7. **hint**: optional help text below the slider.

### Statements

**Function** `[review]`

- `function.1` Picks a number from a range by dragging.

**Variants** `[review]`

- `variant.1` Size: `s` (default), `m`. Changes the thumb size.
- `variant.2` The step sets how fine the value is. With few steps, the slider can show each step as a marker on the track.
- `variant.3` A slider shows no number next to it. It can have a label above it.

**States** `[review]`

- `state.1` Focus: the thumb shows the focus ring when focused with the keyboard and not disabled.
- `state.2` Enabled: the indicator and the thumb are in the primary colour. The rest of the track is in the disabled colour.
- `state.3` Focus: keyboard focus opens the tooltip with the value.
- `state.4` Dragging: the thumb follows the pointer, the value snaps to the nearest step, and the tooltip shows the value.
- `state.5` Disabled: the track is dimmed. The slider shows the value, but it can't be changed or focused.
- `state.6` Read-only: the slider shows the value, without letting people change it.

**Behaviour** `[review]`

- `behaviour.1` The tooltip with the value is on by default.
- `behaviour.2` Takes its direction from the main window's document, so it follows right-to-left languages.
- `behaviour.3` In a right-to-left language, the minimum is at the right.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The touch target of the track and thumb is larger than what is drawn.
- `accessibility.2` Tab moves focus to the slider and away from it. A disabled slider is skipped.
- `accessibility.3` Arrow right or Arrow up increases the value by one step. Arrow left or Arrow down decreases it. In a right-to-left language, Arrow left increases and Arrow right decreases.
- `accessibility.4` Page up and Page down change the value by a tenth of the range, at least one step.
- `accessibility.5` Home sets the minimum. End sets the maximum.
- `accessibility.6` The keys do nothing while the slider is disabled or read-only.
- `accessibility.7` The slider is announced with its label and its value, formatted for the language of the user.
- `accessibility.8` Without a label, the slider has no name.
- `accessibility.9` The hint is read as the description of the slider.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome slider and maps its variables to Home Assistant tokens for the track, thumb, indicator and tooltip.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- A value where the range matters more than the exact number, like a volume, a speed or a percentage.

**Use something else**

- A value without a clear minimum and maximum, or one that people need to enter exactly: a text input with the number type (`src/components/input/ha-input.record.md`).
- Controlling a device on a dashboard or in the more-info dialog: the larger control slider (`src/components/ha-control-slider.record.md`).
- A rough value by dragging and an exact one by typing: the number selector (`src/components/ha-selector/ha-selector-number.record.md`), which shows a slider with a number input next to it.
- The value tooltip of the slider has the same look as a tooltip (`src/components/ha-tooltip.record.md`).

**Guidelines**

- Use the small size in rows and forms, where most sliders live.
- Give a slider a label that names what it controls, like **Volume** or **Speed**.
- When the current value matters, make sure it is visible somewhere else, like in the row or in an input next to the slider. The tooltip only shows while people drag or focus the slider.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                         | By                |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [Slider](https://contributors.home-assistant.io/design/components/slider/), contributors site commit `270b5a8` | contributors site |
