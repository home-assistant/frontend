---
component: Log viewer
element: ha-log-viewer
code:
  - src/components/ha-log-viewer.ts
figma: "[open]"
related:
  - src/components/ha-ansi-to-html.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Log viewer

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows log lines with ANSI colours through `ha-ansi-to-html`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **log**: the scrolling area with the lines.
2. **default slot**: content shown above the lines in the log area.
3. **no matches**: a message when the filter matches no line.
4. **new logs button**: an `ha-button` that scrolls to the bottom when new lines arrive.

### Statements

**Function** `[review]`

- `function.1` Lines are added through a method, and the viewer keeps only the most recent lines up to a maximum.
- `function.2` A filter hides lines that don't match.

**Variants** `[review]`

- `variant.1` Wrap disabled: long lines don't wrap.

**States** `[review]`

- `state.1` New logs: when lines arrive while scrolled up, the new logs button slides in. It is disabled while hidden.

**Behaviour** `[review]`

- `behaviour.1` Follows the bottom while scrolled to the bottom, and stops following when the user scrolls up.
- `behaviour.2` When old lines are trimmed, the scroll position is kept on the same lines.
- `behaviour.3` Filtering waits until typing pauses. Clearing the filter scrolls to the bottom.
- `behaviour.4` Scrolling back to the bottom hides the new logs button.
- `behaviour.5` The new logs button doesn't animate when reduced motion is asked for.

**Content** `[review]`

- `content.1` Lines are always shown left to right in a code font.
- `content.2` The no-matches text and button text are localised.

**Accessibility** `[review]`

- `accessibility.1` The log area can take keyboard focus, so it can be scrolled with the keyboard, and shows a focus ring.
- `accessibility.2` The log area has no role or accessible name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-ansi-to-html` and keeps the lines itself.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
