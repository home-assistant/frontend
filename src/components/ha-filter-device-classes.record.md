---
component: Device classes filter
element: ha-filter-device-classes
code:
  - src/components/ha-filter-device-classes.ts
figma: "[open]"
related:
  - src/components/ha-filter-states.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Device classes filter

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-filter-states`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Fills the options with the device classes of all entities.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The list is rebuilt while expanded, or when there are no options yet.
- `behaviour.2` A device class is listed once, named after the domain of the first entity that has it.
- `behaviour.3` Loads the backend translations for entity components.

**Content** `[review]`

- `content.1` Options are sorted by localised name.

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

Extends `HaFilterStates` and only sets its options, so it renders its list with `ha-filter-list`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
