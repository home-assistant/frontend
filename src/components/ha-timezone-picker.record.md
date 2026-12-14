---
component: Time zone picker
element: ha-timezone-picker
code:
  - src/components/ha-timezone-picker.ts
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

# Time zone picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ha-generic-picker`. Picks an IANA time zone.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` The clear icon can be hidden.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Each option shows the offset and the zone name. The search looks at both.
- `content.2` Mismatch: the label, empty text and no-match text fall back to hard-coded English when there is no translation.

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

A `LitElement` that renders `ha-generic-picker` with the time zones from `@vvo/tzdb`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                               | Reason                                                                                  | By           |
| ------------- | -------------------------------------- | --------------------------------------------------------------------------------------- | ------------ |
| before record | The bare UTC zone is added to the list | The time zone library leaves it out, but it is a valid zone and a common server default | code comment |
