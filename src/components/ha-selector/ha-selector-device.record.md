---
component: Device selector
element: ha-selector-device
code:
  - src/components/ha-selector/ha-selector-device.ts
figma: "[open]"
related:
  - src/components/device/ha-device-picker.record.md
  - src/components/device/ha-devices-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Device selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-device-picker`, or `ha-devices-picker` for more than one device.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single: one device with label and placeholder.
- `variant.2` Multiple: a plain label above a list of devices.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Device and entity filters from the selector limit the devices shown.
- `behaviour.2` When a filter names an integration, config entries load first and nothing renders until they arrive. A failed load counts as no entries.
- `behaviour.3` When the selector switches between single and multiple, the value is converted to one item or a list and the change is fired.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` In multiple mode the label is a plain `<label>` and isn't linked to the picker.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `device` selector type.
- `integration.2` `ha-selector` converts the older device selector format before it gets here.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that picks the single or multiple device picker and builds the filter functions. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
