---
component: ANSI log
element: ha-ansi-to-html
code:
  - src/components/ha-ansi-to-html.ts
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

# ANSI log

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that renders log text with ANSI codes as styled lines in a `<pre>`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **log**: a `<pre>` with one block per line.
2. **line**: styled text parts.
3. **expand row**: an `ha-button` in place of a run of hidden lines while filtering.

### Statements

**Function** `[review]`

- `function.1` Shows log output with ANSI bold, italic, underline, strikethrough, and foreground and background colours.
- `function.2` Filters lines by a search text and highlights the matches.
- `function.3` Lines can be added at the top or bottom, trimmed to a maximum, or cleared.

**Variants** `[review]`

- `variant.1` Wrap (default): long lines wrap. Can be turned off.
- `variant.2` Context lines: while filtering, shows a number of lines around each match.

**States** `[review]`

- `state.1` Context lines are shown in the secondary text colour.

**Behaviour** `[review]`

- `behaviour.1` Search ignores case.
- `behaviour.2` A line without a timestamp belongs to the entry above it. With context lines, a matching entry shows all its lines.
- `behaviour.3` Hidden runs between matches get a button that shows them. After a click, focus moves to the first line it showed.
- `behaviour.4` Lines shown by a button stay visible until the search text changes.
- `behaviour.5` The content is only read on the first render, on purpose: it's a running log. New lines come in through `parseLinesToColoredPre` or `parseTextToColoredPre`, and `clear()` empties it.

**Content** `[review]`

- `content.1` Black foreground resets to the default text colour.
- `content.2` Red, green, yellow and blue use the theme status colours. Magenta, cyan and white use fixed colours.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Highlighting uses the CSS Custom Highlight API when the browser has it.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that builds the log lines with DOM calls, outside the Lit template. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                        | Reason                                                                                                                                        | By           |
| ------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Filtering runs once after a batch of lines is added             | So the hidden lines the user already showed stay shown                                                                                        | code comment |
| before record | A line without a timestamp counts as part of the entry above it | It continues that entry, such as a build's output, so a matching entry shows all its lines                                                    | code comment |
| before record | A single hidden line is shown instead of a button               | The button would take as much room as the line                                                                                                | code comment |
| before record | Expand rows for unchanged gaps are kept, not recreated          | Filtering runs again for every new log line, and recreating the rows would drop keyboard focus                                                | code comment |
| before record | Focus moves to the first revealed line after expanding          | The row with the button is gone once its lines show                                                                                           | code comment |
| 2026-12-16    | The content is only read on the first render, on purpose        | It's a running log. New lines come in through `parseLinesToColoredPre` or `parseTextToColoredPre`, and `clear()` empties it. Agreed on Slack. | bramkragten  |
