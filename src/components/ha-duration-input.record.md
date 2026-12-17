---
component: Duration input
element: ha-duration-input
code:
  - src/components/ha-duration-input.ts
figma: "[open]"
related:
  - src/components/ha-base-time-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Duration input

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-base-time-input`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Enters a duration in days, hours, minutes, seconds and milliseconds.

**Variants** `[review]`

- `variant.1` Days and milliseconds are optional. Seconds are on by default.
- `variant.2` Allow negative: adds a sign.

**States** `[review]`

- `state.1` Required: empty fields show 0 and the input validates itself.
- `state.2` Not required with a value: the input can be cleared.

**Behaviour** `[review]`

- `behaviour.1` Values are normalised, so overflowing units carry over into the next unit.
- `behaviour.2` Hours have no upper limit.
- `behaviour.3` Focus is delegated to the inner input.

**Content**

`[open]`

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

A `LitElement` that renders `ha-base-time-input` in 24-hour format. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                       | Reason                                                      | By           |
| ------------- | ------------------------------ | ----------------------------------------------------------- | ------------ |
| before record | The input takes the full width | For bigger touch targets and no ragged right edge in a form | code comment |
