---
component: Select box
element: ha-select-box
code:
  - src/components/ha-select-box.ts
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

# Select box

## 1. Requirements

### Purpose

`[review]`

A select box lets people pick one option from a small set, when the options need explaining. Each option is a card with room for a description or an image, and all options are visible at once, so people can compare them before they choose.

### Scope

`[review]`

Built on `LitElement`. A grid of options as boxes, built on `ha-radio-group`.

### Out of scope

`[review]`

- Options that explain themselves.
- Long lists of options.
- A setting that turns one thing on or off.
- Picking several options.

### Anatomy

`[review]`

1. **card**: the bordered container of an option. The whole card can be selected.
2. **image**: optional, below the text, or next to it in a single column. It can have a dark mode version and can be mirrored in right-to-left languages.
3. **radio button**: shows which option is selected.
4. **label**: the name of the option.
5. **description**: optional, a short explanation below the label.

### Statements

**Function** `[review]`

- `function.1` Picks one option from a small set, with all options visible at once.

**Variants** `[review]`

- `variant.1` Columns: up to a maximum, three by default.
- `variant.2` Horizontal: with one column, the image sits beside the text.
- `variant.3` Stacked image: with one column, the image fills the width below the text.
- `variant.4` With more options than columns, the options wrap to the next row.

**States** `[review]`

- `state.1` Selected: the box gets a primary tint.
- `state.2` Disabled: the whole select box or one option. The content is dimmed.
- `state.3` Hover: the box gets a light tint.
- `state.4` Disabled: a disabled option can't be picked.

**Behaviour** `[review]`

- `behaviour.1` Fires `value-changed` when another option is picked, not when disabled.
- `behaviour.2` Selecting an option doesn't change the value on its own. The page sets the new value.

**Content** `[review]`

- `content.1` Long labels are cut off with an ellipsis. Descriptions wrap.

**Accessibility** `[review]`

- `accessibility.1` Each radio is labelled by the option label and described by its description.
- `accessibility.2` Images have an empty alt text.
- `accessibility.3` Tab moves focus into the group, to the selected option, and out of it again.
- `accessibility.4` The arrow keys move to the next or previous option and select it. Disabled options are skipped.
- `accessibility.5` Space selects the focused option.
- `accessibility.6` The whole card is the target, not only the radio button.
- `accessibility.7` The options are announced as a group of radio buttons, with whether each is selected or disabled.
- `accessibility.8` The group has no name of its own.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-radio-group` with `ha-radio-option` elements in labels.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- Picking one option from a small set, where the options need a description or an image. For example the unit system in the general settings, or the mode of an automation.

**Use something else**

- Options that explain themselves: a select (`src/components/ha-select.record.md`) or a radio group (`src/components/radio/ha-radio-group.record.md`). A select box takes more room than it needs.
- Long lists: a select (`src/components/ha-select.record.md`).
- A setting that turns one thing on or off: a switch (`src/components/ha-switch.record.md`). When both values are ways of showing something, each with its own name, they are options: use a select box. For example Bar and Needle for the display type of the gauge card.
- Picking several options: checkboxes (`src/components/ha-checkbox.record.md`).
- Picking an option for a device: a select menu (`src/components/ha-control-select-menu.record.md`).
- Showing a select box in a form from a schema: a selector (`src/components/ha-selector/ha-selector.record.md`).

**Guidelines**

- Set the maximum number of columns to fit the content. Fewer columns give longer descriptions more room.
- In a single column, stack the image below the text when it needs the full width, like a wide preview.
- Keep the label short: a word or two that names the option, like **Single** or **Restart**. Don't put the whole explanation in the label.
- Use the description to explain what the choice means, in a sentence or two.
- Use an image when a picture explains the option faster than words, like the layout of a card. Images are decorative: the label must make sense on its own.
- Show it once: explain an option with a description or an image, not both. Saying the same thing twice takes room and gives people two chances to misread it. When a live preview already shows the result, a description is enough.
- Put a heading or label above the select box that names the choice.

## 5. Decision log

| Date          | Decision                                                                                                                               | Reason                                                                                                                                                                                                            | By                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site                                                                                                    | [Select box](https://contributors.home-assistant.io/design/components/select-box/), contributors site commit `270b5a8`                                                                                            | contributors site |
| 2026-12-28    | Two named ways of showing something are options, not an on or off setting. Explain an option with a description or an image, not both. | The gauge card display type, Bar or Needle, moved from a switch to a select box, with a description and the live preview. [#57198](https://github.com/home-assistant/frontend/pull/57198#issuecomment-8149084470) | mbb365            |
