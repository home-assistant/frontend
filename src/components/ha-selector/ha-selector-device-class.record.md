---
component: Device class selector
element: ha-selector-device_class
code:
  - src/components/ha-selector/ha-selector-device-class.ts
figma: "[open]"
related:
  - src/components/ha-device-class-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Device class selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-device-class-picker`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Single or multiple, set by the selector.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The unit filter in the context limits the device classes.
- `behaviour.2` When the unit changes and a required single field has no value, the only device class for that unit is preselected.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `device_class` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-device-class-picker` at full width. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                               | Reason                                                                              | By           |
| ------------- | -------------------------------------- | ----------------------------------------------------------------------------------- | ------------ |
| before record | An optional field is never preselected | A unit doesn't imply a device class                                                 | code comment |
| before record | Preselect only when the unit changes   | A form that opens with a unit and a device class the user cleared stays without one | code comment |
