---
component: List item switch
element: ha-list-item-switch
code:
  - src/components/item/ha-list-item-switch.ts
figma: "[open]"
related:
  - src/components/item/ha-list-item-base.record.md
  - src/components/ha-switch.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# List item switch

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-list-item-base`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **row**: a `<label>` around the whole row.
2. **input**: a hidden native checkbox with the switch role.
3. **switch**: an `ha-switch` at the end that only shows the state.

### Statements

**Function** `[review]`

- `function.1` A row with a switch at the end. Clicking anywhere on the row toggles it.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Checked: the switch is on.
- `state.2` Disabled: the input and the switch are disabled.
- `state.3` Hover on the row shows the switch's hover colour.
- `state.4` Keyboard focus on the input shows a focus ring on the switch.

**Behaviour** `[review]`

- `behaviour.1` Fires `change` when toggled.
- `behaviour.2` With haptic on, gives light haptic feedback on toggle.
- `behaviour.3` Focus goes to the input. Activating from a list clicks the input.

**Content** `[review]`

- `content.1` There is no end slot. The start slot is for icons and avatars.

**Accessibility** `[review]`

- `accessibility.1` The input is named by the headline and described by the supporting text.
- `accessibility.2` The `ha-switch` is inert and hidden from assistive technology.
- `accessibility.3` The switch is its own tab stop, so the row doesn't join a list's roving tabindex.
- `accessibility.4` Outside a list, the row has no role.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

Extends `HaListItemBase` and renders its base as a `<label>` with a native checkbox and an inert `ha-switch`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                 | Reason                                              | By           |
| ------------- | -------------------------------------------------------- | --------------------------------------------------- | ------------ |
| before record | The input is in this shadow root, not inside `ha-switch` | So it can point at the headline and supporting text | code comment |
| before record | The row gives the switch its hover and focus styles      | The switch is inert                                 | code comment |
