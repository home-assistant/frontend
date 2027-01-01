---
component: Trace timeline
element: hat-trace-timeline
code:
  - src/components/trace/hat-trace-timeline.ts
figma: "[open]"
related:
  - src/components/trace/ha-timeline.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Trace timeline

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Lists what happened in a trace as `ha-timeline` entries: the trigger, each step, logbook entries, time passed, and how the run ended.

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

- `state.1` Selected: the entry's icon uses the primary colour.
- `state.2` Error: the last entry is red when the run stopped with an error.
- `state.3` Mismatch: a style rule colours the last entry red when it has a `condition` class, but no entry gets that class, so it never applies. Errors are coloured through the `error` class (`state.2`).

**Behaviour** `[review]`

- `behaviour.1` Logbook entries are placed between the steps by time. Time passed between entries shows as a label entry.
- `behaviour.2` Choose and if blocks say which option ran.
- `behaviour.3` Logbook entries beyond the first few of a group are behind show more.
- `behaviour.4` The last entry says how the run ended: still running, debugged, not triggered, finished, aborted, cancelled or stopped, with the time and run time.
- `behaviour.5` With picking on, step entries are focusable. A click, Enter or Space selects one and fires a value changed event. A new trace selects the first step when the selection isn't in it.
- `behaviour.6` Hovering a pickable entry raises its icon.

**Content** `[review]`

- `content.1` Texts are localised. Times follow the user's locale.

**Accessibility** `[review]`

- `accessibility.1` Mismatch: pickable entries are focusable but have no role or selected state, so they aren't announced as choices.
- `accessibility.2` Mismatch: focus removes the outline and only changes the icon colour.

**Integration** `[review]`

- `integration.1` Reads translations, config, states, entity registries, services and formatters from context, so it only works inside the app's context providers.
- `integration.2` Rendered by `ha-trace-timeline`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that builds the entries with helper classes for time, logbook and actions.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
