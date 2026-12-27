---
component: Statistic picker
element: ha-statistic-picker
code:
  - src/components/entity/ha-statistic-picker.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
  - src/components/entity/state-badge.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Statistic picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with a list of long-term statistics.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **field**: shows the picked statistic with its badge or icon, name and context, and an optional edit button.
2. **option row**: state badge or icon, name, context and optionally the statistic ID.
3. **missing entity option**: an extra row at the end that opens help.

### Statements

**Function** `[review]`

- `function.1` Picks one statistic. Statistics are grouped as entities, external statistics and statistics without a state, in that order.
- `function.2` The list can be filtered by statistic type, unit, unit class, device class and excluded statistics, or limited to entities.

**Variants** `[review]`

- `variant.1` Can edit: the field shows an edit button that fires an edit event.

**States** `[review]`

- `state.1` Loading: while the list is being fetched.
- `state.2` Load error: shows a localised error, and the picker can retry.

**Behaviour** `[review]`

- `behaviour.1` Fetches the statistics when first shown and when the statistic type changes, unless the caller passes them.
- `behaviour.2` An exact match on the entity or statistic ID is moved to the top of the search results.
- `behaviour.3` The missing entity option opens a documentation page in a new tab, and doesn't change the value.
- `behaviour.4` The user's profile setting can show statistic IDs in the rows.
- `behaviour.5` `open()` opens the list.

**Content** `[review]`

- `content.1` The placeholder, empty, no match, unknown, no state and missing entity texts are localised.
- `content.2` External statistics show their integration name.

**Accessibility** `[review]`

- `accessibility.1` The edit button has a localised accessible name, but it doesn't name the statistic.

**Integration** `[review]`

- `integration.1` Gets states, registries, localisation, formatters, config and the API from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-generic-picker` with `state-badge` in its rows. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                  | Reason                                                                                        | By           |
| ------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------- | ------------ |
| before record | Only the latest fetch may update the list | Changing the statistic types starts a new request, and an older answer must not overwrite it. | code comment |
