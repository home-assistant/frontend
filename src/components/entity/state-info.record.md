---
component: State info
element: state-info
code:
  - src/components/entity/state-info.ts
figma: "[open]"
related:
  - src/components/entity/state-badge.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# State info

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows an entity's badge and name, with a secondary line below.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **badge**: a `state-badge` for the entity.
2. **name**: the entity name on one line.
3. **secondary line**: slotted content, or the time since the last change when in a dialog.
4. **tooltip**: in a dialog, a tooltip with the last changed and last updated times.

### Statements

**Function** `[review]`

- `function.1` Shows which entity a row is about.

**Variants** `[review]`

- `variant.1` In dialog: the secondary line shows the relative time since the last change, with a tooltip for both times.
- `variant.2` Colour: a given colour tints the badge and turns off state colouring.

**States** `[review]`

- `state.1` Renders nothing without an entity or before formatters are available.

**Behaviour**

- `behaviour.1` `[open]` In More Info for an update entity, the badge shows the icon chosen in entity settings in preference to the entity picture.
- `behaviour.2` `[open]` Clearing the chosen icon shows the entity picture again when one is available.

**Content** `[review]`

- `content.1` The name and secondary line are cut off with an ellipsis on one line. The full name is in the `title`.
- `content.2` The tooltip labels are localised.

**Accessibility** `[review]`

- `accessibility.1` The tooltip opens on hover, focus or click of the relative time.

**Integration** `[review]`

- `integration.1` Gets formatters and localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `state-badge`, `ha-relative-time` and `ha-tooltip`.
- Mismatch: a `secondary-line` host attribute is styled, but it isn't declared as a property.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                          | Reason                                                      | By             |
| ------------- | ------------------------------------------------- | ----------------------------------------------------------- | -------------- |
| before record | The colour is set as an inline style on the badge | The badge's own colour option only colours active entities. | code comment   |
| 2026-12-08    | Invalid CSS fixed                                 | `no-wrap` changed to `nowrap`, which keeps today's look     | matthiasdebaat |
