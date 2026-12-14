---
component: Devices picker
element: ha-devices-picker
code:
  - src/components/device/ha-devices-picker.ts
figma: "[open]"
related:
  - src/components/device/ha-device-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Devices picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Picks several devices with a stack of `ha-device-picker` fields.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **picked devices**: one `ha-device-picker` for each picked device.
2. **add field**: an empty `ha-device-picker` at the end to add a device.

### Statements

**Function** `[review]`

- `function.1` Picks a list of devices. Each picked device can be changed or cleared in its own field.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The add field leaves out devices that are already picked, and empties itself after a pick.
- `behaviour.2` Clearing a picked field removes that device from the list.
- `behaviour.3` Required only applies to the add field, and only while no device is picked.

**Content** `[review]`

- `content.1` The domain filters are lists. They show only devices with entities from those domains, or no devices with entities of them, and are passed on to the device picker.

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-device-picker` fields. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                          | Reason                                             | By             |
| ---------- | --------------------------------- | -------------------------------------------------- | -------------- |
| 2026-12-05 | JSDoc corrected to match the code | Mismatch fixed in the JSDoc: `content.1` rewritten | matthiasdebaat |
