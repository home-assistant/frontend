---
component: Trace path details
element: ha-trace-path-details
code:
  - src/components/trace/ha-trace-path-details.ts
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

# Trace path details

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows the details of the selected step of a trace, with tabs for step config, changed variables and logbook.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **step info**: heading, iterations, time, result, errors and a link to a child trace.
2. **not triggered notice**: an info alert when the selected trigger didn't fire.
3. **tabs**: `ha-tab-group` with the three views.
4. **view**: the content of the selected tab.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled steps show only a note.

**Behaviour** `[review]`

- `behaviour.1` The step config tab shows the selected step's config as YAML, with its targets or trigger references.
- `behaviour.2` Repeated steps show one block per iteration, numbered by the recorded repeat index.
- `behaviour.3` The logbook tab shows the entries from the step's start until the next step.
- `behaviour.4` Provides trigger ID options to the trigger components it renders.

**Content** `[review]`

- `content.1` Texts are localised. Times follow the user's locale.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Renders components from `src/panels/config/automation/` and `src/panels/logbook/`.
- `integration.2` Reads translations, config, states, entity registries, services, formatters, manifests and trigger and condition descriptions from context, so it only works inside the app's context providers.
- `integration.3` Used by the automation and script trace pages.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with `ha-tab-group` and `ha-code-editor`.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                 | Reason                                                                                 | By           |
| ------------- | ---------------------------------------- | -------------------------------------------------------------------------------------- | ------------ |
| before record | Iterations use the recorded repeat index | A repeat keeps only its last iterations, so the array index isn't the real one         | code comment |
| before record | Choose options have no logbook slice     | These nodes have no trace records, so there is no start time to slice the logbook with | code comment |
