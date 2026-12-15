---
component: Selector
element: ha-selector
code:
  - src/components/ha-selector/ha-selector.ts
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

# Selector

## 1. Requirements

### Purpose

`[review]`

A selector describes a value, like "an entity from the light domain", "a number between 0 and 100" or "one of these options". The selector component takes that description and shows the matching control, so the same kind of value looks the same everywhere in Home Assistant. Selectors are shared: integrations use them for the fields of their actions and in their config and options flows, blueprints for their inputs, and the frontend in its own forms, like the visual editors of dashboard cards.

### Scope

`[review]`

Built on `LitElement`. The dispatcher: it loads and renders the `ha-selector-<type>` element for the selector it gets.

### Out of scope

`[review]`

- A whole form, with labels, helpers, errors and layout. That is the form.

### Anatomy

`[review]`

1. **control**: one `ha-selector-<type>` element for the selector type. It is often another component, like the entity picker or the switch. The selector has no parts of its own.

### Statements

**Function** `[review]`

- `function.1` Renders the right selector element for a selector config.

**Variants** `[review]`

- `variant.1` Text: free text in a text input. It can grow to several lines, hide what people type for a password, check for an email or web address, show fixed text before or after the value, and take a list of values. It gives text, or a list of texts.
- `variant.2` Number: with a range, a slider with a field next to it to type the exact number. It can also show only the field, which it does without a range. A unit and a step size are optional. It gives a number.
- `variant.3` Boolean: a switch, with the label next to it. It gives on or off.
- `variant.4` Select: one option out of a list, each with a value and a label people see. A short list shows as radio buttons, a longer one in a dropdown, unless the selector is told which to use.
- `variant.5` Select as a select box: the options show as large tiles, with a description and optionally an image.
- `variant.6` Select with several options picked: as a list, the options show as checkboxes. The selector can let people type their own value, and sort the options by label.
- `variant.7` Select with several options picked, as a dropdown: the picked options show as chips, followed by an add button that opens the list of options.
- `variant.8` Entity: the entity picker. It can offer only the entities that fit, by their domain, device class, integration, supported features or unit. People pick one entity or several. It gives an entity, or a list of entities.
- `variant.9` Device: the device picker. It can filter on the device itself, like its integration or manufacturer, or only offer devices with matching entities. People pick one device or several. It gives a device, or a list of devices.
- `variant.10` Area: the area picker. It can filter on the entities and devices in an area. People pick one area or several. It gives an area, or a list of areas.
- `variant.11` Floor and label: they work like the area selector. The label selector has no filters. They give a floor or label, or a list of them.
- `variant.12` Target: what an action works on. People add entities, devices, areas, floors and labels, in any mix, and the action applies to all of them. What can be added can be filtered, like in the entity and device selectors.
- `variant.13` Time, date, and date and time: a time of day, a date, or both. The time selector shows seconds, unless they are turned off.
- `variant.14` Duration: an amount of time, like a delay or a transition, in hours, minutes and seconds. Days and milliseconds can be added, and the seconds left out.
- `variant.15` Duration with a sign: a duration can be negative, like an offset to sunset. In the offset version, people first choose **No offset**, **Before** or **After**, and then enter the duration.
- `variant.16` Colour temperature: a slider with the colour of the light behind it, in kelvin or in mireds.
- `variant.17` RGB colour: a colour, picked with the colour picker of the browser.
- `variant.18` Theme colour: for the colour of something on a dashboard. It offers the colours of the theme by name, so the colour follows the theme.
- `variant.19` Icon: a searchable list of all icons. It can show the icon that is used when people pick none.
- `variant.20` State: the possible states of one entity, with their translated names, like heat for a thermostat. In a form, that entity often comes from another field. It gives the state.
- `variant.21` Location shows a map. Template and object are code editors, and an object with fields is a list of small forms. Action, condition and trigger show the automation editor for their part. Media browses media from the media players.

**States** `[review]`

- `state.1` Required by default.
- `state.2` Disabled: the control is disabled.
- `state.3` Hover, focus, errors and other states of the control are those of the component it renders.

**Behaviour** `[review]`

- `behaviour.1` The type is the first key of the selector config. Its element loads on demand when the selector changes.
- `behaviour.2` The older `ui-action` and `ui-color` keys map to `ui_action` and `ui_color`.
- `behaviour.3` Older entity and device selector configs are converted before they are passed on.
- `behaviour.4` All common inputs are passed to the selector element.
- `behaviour.5` Validity comes from the selector element when it has a check. Otherwise a required field is valid only with a value.
- `behaviour.6` Focus is passed to the selector element.
- `behaviour.7` When people change the value, the selector reports the new value. Its shape depends on the type.
- `behaviour.8` Focus that reaches the selector from outside, such as a form focusing its first field, is passed on to the selector element.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The selector adds no keys or announcements of its own. Keyboard support, focus and what a screen reader announces come from the control it shows.

**Integration** `[review]`

- `integration.1` Used by forms and by selectors that nest other selectors, such as `ha-selector-choose` and `ha-selector-numeric_threshold`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with a map from selector type to a lazy import. It renders the element with a dynamic element directive. Its shadow root delegates focus. No custom properties of its own.

## 4. Usage

`[review]`

**When to use**

- Rendering fields one by one, from selectors you get from somewhere else, like the fields of actions, triggers and conditions, and blueprint inputs.

**Use something else**

- A form: put the selector in the schema of a form (`src/components/ha-form/ha-form.record.md`). The form renders it, with labels, helpers, errors and layout. That is what you need most of the time.
- Picking an entity, device or area without a selector: the entity picker (`src/components/entity/ha-entity-picker.record.md`), the device picker (`src/components/device/ha-device-picker.record.md`) or the area picker (`src/components/ha-area-picker.record.md`).
- A few options that need explaining, without a selector: a select box (`src/components/ha-select-box.record.md`).

**Guidelines**

- Pick the most specific selector for the value. The more specific the selector, the less people have to type, and the fewer mistakes they can make.
- Use the entity selector for an entity. Don't ask people to type an entity ID in a text field.
- Show the options of a select as a select box for a few options that need explaining.
- Use the target selector for actions, so people can say "all lights in the living room" instead of picking each light. To pick one specific entity, use the entity selector.

## 5. Decision log

| Date          | Decision                                                                      | Reason                                                                                                             | By                        |
| ------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| before record | Migrated from the contributors site                                           | [Selector](https://contributors.home-assistant.io/design/components/selector/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | A select with several options shows chips and an add button, as the code does | Design review of #56520: follows the code, see #55416                                                              | Matthias (matthiasdebaat) |
