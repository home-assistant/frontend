---
component: Users picker
element: ha-users-picker
code:
  - src/components/user/ha-users-picker.ts
figma: "[open]"
related:
  - src/components/user/ha-user-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Users picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Picks several users with a stack of `ha-user-picker` fields.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: optional text above the list.
2. **picked users**: one `ha-user-picker` for each picked user.
3. **add field**: an empty `ha-user-picker` at the end.

### Statements

**Function** `[review]`

- `function.1` Picks a list of users. Each picked user can be changed or cleared in its own field.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Renders nothing until the users are loaded.
- `state.2` The add field is disabled when every user is already picked.

**Behaviour** `[review]`

- `behaviour.1` Each field only offers users that aren't picked yet, plus its own user. System generated users are left out.
- `behaviour.2` Clearing a field removes that user from the list.

**Content** `[review]`

- `content.1` The default add placeholder is localised.

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the label is a `label` element that isn't linked to any field.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-user-picker` fields. No custom properties of its own.
- If fetching users fails, the error isn't handled and the component stays empty.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
