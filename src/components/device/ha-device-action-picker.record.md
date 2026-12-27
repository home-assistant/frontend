---
component: Device action picker
element: ha-device-action-picker
code:
  - src/components/device/ha-device-action-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Device action picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `HaDeviceAutomationPicker` in `device/ha-device-automation-picker.ts`, a base class with no tag and no record. The base renders `ha-generic-picker`, see its record. Lists the actions a device offers.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Lists the device actions of the given device and returns the picked one.
- `function.2` With no device or no actions, the field is disabled and shows a not supported message.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` When the device changes, the list is fetched again and the first action is picked. With no actions, an empty action for the device is set.
- `behaviour.2` Long option labels wrap onto more lines instead of being cut off.

**Content** `[review]`

- `content.1` The no actions, not supported and unknown action texts are localised.
- `content.2` Mismatch: this class defines its own unknown action text, but the base never reads it. The base always passes the action key as the unknown item text.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Gets localisation, entity states, the entity registry, formatters and the API from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `HaDeviceAutomationPicker`, an abstract `LitElement` that renders `ha-generic-picker`. This class only passes the fetch and localise functions and its texts. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                         | Reason                                                                                       | By           |
| ------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------ |
| before record | The base renders nothing for one update after the device changes | To start with a clean DOM. The comment names `paper-listbox`, which the base no longer uses. | code comment |
| before record | Option rows can wrap onto more lines                             | Device automation labels are often longer than the field.                                    | code comment |
| before record | A failed fetch counts as an empty list                           | Asking a removed device for its automations fails instead of returning an empty list.        | code comment |
