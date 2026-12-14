---
component: User picker
element: ha-user-picker
code:
  - src/components/user/ha-user-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
  - src/components/user/ha-user-badge.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# User picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with a list of users.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: the picked user's badge and name.
2. **option row**: a user badge and the user's name.

### Statements

**Function** `[review]`

- `function.1` Picks one user. System generated users are left out.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Loading: while users are fetched.
- `state.2` Load error: shows a localised error, and the picker can retry.
- `state.3` A value that isn't a known user shows its ID.

**Behaviour** `[review]`

- `behaviour.1` Fetches users on first update, unless the caller passes them.
- `behaviour.2` Search matches the name and the username.
- `behaviour.3` Fires a change event after the value changes.

**Content** `[review]`

- `content.1` The placeholder, unknown, no match and load error texts are localised.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Gets the API and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-generic-picker` with `ha-user-badge` in its rows. No custom properties of its own.
- Mismatch: `disabled` is declared but never passed to the inner picker, so it has no effect.
- Mismatch: `noUserLabel` is declared but never used.
- Mismatch: the inner picker's value change event isn't stopped before the component fires its own, so listeners can get it twice.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
