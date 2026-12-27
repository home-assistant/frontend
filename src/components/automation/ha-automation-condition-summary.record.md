---
component: Automation condition summary
element: ha-automation-condition-summary
code:
  - src/components/automation/ha-automation-condition-summary.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Automation condition summary

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders the heading line of a condition row in the automation editor.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **label**: the condition text.
2. **threshold and options**: dashboard editor parts that summarise the condition's settings, shown when there is a description.
3. **targets**: the condition's targets, or a prompt when a target is required.
4. **references**: a named slot for extra items.
5. **note icon**: a comment icon with a tooltip that shows the row note.

### Statements

**Function** `[review]`

- `function.1` Shows the label, the condition's settings, its targets and its note in one heading.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Target required: a target is required when the condition type has a target or is a state condition, but not while the row is new.
- `state.2` Device conditions show their targets as not interactive.

**Behaviour** `[review]`

- `behaviour.1` Targets come from the condition's target, its entity ID or its device ID, in that order.
- `behaviour.2` Groups named in the targets are not expanded.

**Content** `[review]`

- `content.1` The note in the tooltip is cut to a maximum length with an ellipsis and keeps its line breaks.
- `content.2` The heading wraps onto more lines when it runs out of room.

**Accessibility** `[review]`

- `accessibility.1` The heading is an `h3`.
- `accessibility.2` The note icon is focusable, has the `img` role and a localised accessible name. Its text is in a tooltip.

**Integration** `[review]`

- `integration.1` Depends on dashboard editor code in `src/panels/config/automation/` for the threshold, options and targets parts.
- `integration.2` Gets localisation from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders automation editor parts from `src/panels/config/automation/` and provides the target expand group context. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                      | Reason                                                              | By           |
| ------------- | --------------------------------------------- | ------------------------------------------------------------------- | ------------ |
| before record | Sets the target expand group context to false | Triggers and conditions don't expand the groups their targets name. | code comment |
