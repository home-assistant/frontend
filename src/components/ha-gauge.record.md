---
component: Gauge
element: ha-gauge
code:
  - src/components/ha-gauge.ts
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

# Gauge

## 1. Requirements

### Purpose

`[review]`

A gauge shows one value on a half circle dial, with the number printed in the middle. The dial adds context: where the value sits in its range, and how good or bad that is.

### Scope

`[review]`

Built on `LitElement`. A half-circle gauge drawn in SVG, with the value as text.

### Out of scope

`[review]`

- A value without a meaningful minimum and maximum. The dial has nothing to show then.

### Anatomy

`[review]`

1. **track**: the empty half circle, the full range from the minimum to the maximum.
2. **levels**: optional coloured segments of the arc.
3. **value arc**: the filled part of the track, up to the value.
4. **value text**: the formatted value and unit, or the label of the current level, in the middle.
5. **needle**: in needle mode, replaces the value arc and points at the value.

### Statements

**Function** `[review]`

- `function.1` Shows one value within a known range on a half circle dial.

**Variants** `[review]`

- `variant.1` Value arc (default): fills the arc up to the value.
- `variant.2` Needle: a needle points at the value.
- `variant.3` Levels: the arc is split into coloured segments. When the first level doesn't start at the minimum, a segment in the info colour is added from the minimum.
- `variant.4` The colour of the value arc can carry meaning: the success, warning or error colour, based on where the value is.
- `variant.5` Without a colour set, the value arc has no colour.
- `variant.6` Each level starts at its own value and runs up to the next one. The levels show the whole scale at once, so people see both the value and how close it is to the next segment.

**States** `[review]`

- `state.1` When the current level has a label, the label replaces the value and unit.
- `state.2` The gauge is not interactive. It has no hover, focus, pressed or disabled state.

**Behaviour** `[review]`

- `behaviour.1` The arc and needle animate to the value after the first render, and on each change.
- `behaviour.2` The value text scales to fit its box. It is measured again when the gauge gets a layout box, for example when a hidden section is shown.
- `behaviour.3` A value below the minimum or above the maximum is shown at the start or end of the dial. The value text still shows the real value.

**Content** `[review]`

- `content.1` The value is formatted for the locale. A percent unit follows the locale's spacing rule.
- `content.2` The value text is always laid out left to right.
- `content.3` A unit other than percent is shown after a space.

**Accessibility** `[review]`

- `accessibility.1` The gauge has no role or ARIA values. Screen readers read the value and unit as text.
- `accessibility.2` The gauge doesn't take focus and has no keyboard interaction.
- `accessibility.3` The dial, and the severity it shows, has no text alternative. Severity is shown through colour only. The value text is the part that doesn't depend on colour.

**Integration** `[review]`

- `integration.1` Only used by dashboard gauge cards and energy gauge cards.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders SVG and uses a `ResizeController` to measure the value text again.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- One value that lives within a known range, where the position in that range matters, like a temperature, a battery level or a percentage.
- A value with a severity, like good, warning or bad.

**Use something else**

- A level inside a settings row or a list: a bar (`src/components/ha-bar.record.md`). It takes far less room.
- A value people can change: a control, like a control circular slider (`src/components/ha-control-circular-slider.record.md`) or a control slider (`src/components/ha-control-slider.record.md`).

**Guidelines**

- Colour the dial by severity, so the colour means something. Don't leave the colour out.
- Use the info colour when the value has no good or bad.
- Show the unit after the value, when the value has one.
- Give a level a label when a word says more than the number, like **Low** or **High**.

## 5. Decision log

| Date          | Decision                                                         | Reason                                                                                                       | By                        |
| ------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------- |
| before record | The text is measured again when the gauge gets a layout box      | Nothing else re-renders the gauge when a section hidden by a visibility condition is revealed                | code comment              |
| before record | An empty text box keeps the last good view box and retries later | A view box without width or height would hide the label                                                      | code comment              |
| before record | The host is a block element                                      | An inline element never reports a size to a resize observer                                                  | code comment              |
| before record | Migrated from the contributors site                              | [Gauge](https://contributors.home-assistant.io/design/components/gauge/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | Screen readers read the gauge value and unit as text             | Design review of #56520                                                                                      | Matthias (matthiasdebaat) |
