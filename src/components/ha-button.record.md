---
component: Button
element: ha-button
code:
  - src/components/ha-button.ts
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

# Button

## 1. Requirements

### Purpose

`[review]`

A button starts an action, like saving a form, opening a dialog or deleting an item. Its appearance shows how important the action is. Its variant shows what kind of action it is.

### Scope

`[review]`

Built on the Web Awesome button, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[review]`

- Going somewhere else. That is a link.

### Anatomy

`[review]`

1. **container**: the button surface, with its background, border and corner radius.
2. **start**: optional content before the label, usually an icon.
3. **label**: the text.
4. **end**: optional content after the label, usually an icon.
5. **caret**: optional arrow that shows the button opens a menu.
6. **spinner**: replaces the start, label and end while the button is loading.

### Statements

**Function** `[review]`

- `function.1` Starts an action when selected.

**Variants** `[review]`

- `variant.1` Size: `xs`, `s`, `m` (default), `l`.
- `variant.2` Variant: `brand` (default), `neutral`, `success`, `warning`, `danger`.
- `variant.3` Appearance: `accent` (default, from Web Awesome), `filled`, `outlined`, `plain`.
- `variant.4` Size `xl` is not supported.
- `variant.7` The appearance sets how much attention the button draws. Accent draws the most. Plain draws the least.
- `variant.8` Accent has the loudest fill. Filled has a softer fill. Outlined has only a border. Plain has no fill and no border.
- `variant.9` The variant sets the colour and its meaning. Brand is for most actions. Danger is for destructive actions. Warning and success are for actions that relate to a warning or a success state. Neutral carries no meaning through colour.

**States** `[review]`

- `state.1` Disabled: no interaction. Each appearance uses the disabled tokens.
- `state.2` Loading: shows the spinner and ignores clicks.
- `state.3` Pressed: with `aria-pressed` the button is a toggle button.
- `state.4` Hover is only shown on devices that support hover, and not while disabled or loading.
- `state.5` Active (held down): the fill changes to the variant's active token.
- `state.6` Hover: the background changes to the variant's hover fill.
- `state.7` Focus: keyboard focus shows a focus ring outside the button.
- `state.8` Disabled: the button is skipped when moving through the page with the keyboard.
- `state.9` Loading: the button keeps its size.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The label can wrap to more lines.
- `content.2` In an `xs` button, icons in the start and end slots are smaller than the default icon size.
- `content.3` A label that can't wrap is cut off with an ellipsis.

**Accessibility** `[review]`

- `accessibility.1` `aria-pressed` is set on the inner `<button>`, not only on the host.
- `accessibility.2` The caret is a Web Awesome `<wa-icon>`.
- `accessibility.3` Tab moves focus to the button and away from it.
- `accessibility.4` Enter or Space selects the button. While loading, they do nothing.
- `accessibility.5` The focus ring only shows for keyboard focus, not for mouse or touch.
- `accessibility.6` A screen reader announces the button with its label.
- `accessibility.7` A button with only an icon has no text to announce, so it needs a name.
- `accessibility.8` While loading, the button is announced as busy.
- `accessibility.9` A disabled button is announced as disabled.

**Integration** `[review]`

- `integration.1` The box shadow and the label overflow can be set with custom properties. The older button height property still works.

### Ruled out

- The Web Awesome appearance `filled-outlined`. Four appearances keep the scale of attention clear, from accent to plain.

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome button and maps its variables to Home Assistant tokens for size, padding, radius, font and the fill colours of each variant.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- An action that changes something, like **Save**, **Delete** or **Enable**.
- Confirming or dismissing a dialog (`src/components/ha-dialog.record.md`).
- Opening a dialog or a menu.

**Use something else**

- An action that takes a while and needs to show how it went: a progress button (`src/components/buttons/ha-progress-button.record.md`).
- A list of actions: a dropdown (`src/components/ha-dropdown.record.md`).
- Turning a setting on or off: a switch (`src/components/ha-switch.record.md`).

**Guidelines**

- Use a plain button to cancel or dismiss. Don't give the way out as much weight as the main action.
- Use the danger variant for destructive actions, not the brand colour.
- Say in the label what happens when the button is selected. Avoid labels that could mean anything, like **OK** or **Submit**.
- Use sentence case.
- Use "remove" for things that can be added back, like a card on a dashboard. Use "delete" only for something that is gone for good.
- Avoid icons in `xs` buttons: the label carries the meaning on its own. Use an icon there only when the button must be recognised at a glance in a dense layout, and only a common one that people recognise by its shape, like close, add or settings.

## 5. Decision log

| Date          | Decision                                                                    | Reason                                                                                                         | By                           |
| ------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| before record | Icons in an `xs` button are smaller than the default icon size              | A default-size icon would fill the whole button                                                                | code comment                 |
| before record | `aria-pressed` is set on the inner button, on every update while it is used | The inner element gets focus, so it carries the state, and the base class can render a new element             | code comment                 |
| before record | Migrated from the contributors site                                         | [Button](https://contributors.home-assistant.io/design/components/button/), contributors site commit `270b5a8` | contributors site            |
| 2026-12-05    | JSDoc corrected to match the code                                           | Mismatch fixed in the JSDoc: `accessibility.2` rewritten, `integration.1` rewritten, `variant.5` removed       | matthiasdebaat               |
| 2026-12-08    | Size `xl` dropped                                                           | No style and no use. If a need comes up, it gets designed first.                                               | matthiasdebaat and wendevlin |
| 2026-12-08    | Appearance `filled-outlined` ruled out                                      | Four appearances keep the scale of attention clear, from accent to plain.                                      | matthiasdebaat and wendevlin |
