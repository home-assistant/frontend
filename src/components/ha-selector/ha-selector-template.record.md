---
component: Template selector
element: ha-selector-template
code:
  - src/components/ha-selector/ha-selector-template.ts
figma: "[open]"
related:
  - src/components/ha-code-editor.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Template selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-code-editor` in Jinja mode, with a live preview.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **warning**: an alert with a documentation link, when the text looks like YAML.
2. **label**: a paragraph with an asterisk when required.
3. **editor**: the code editor, with entity and icon completion.
4. **result**: the rendered result or an error, while testing.
5. **helper**: optional helper text below.

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled makes the editor read-only.
- `state.2` Testing: the template renders live below the editor.

**Behaviour** `[review]`

- `behaviour.1` A warning shows when the text contains YAML keys such as `template:` or `sensor:`.
- `behaviour.2` The test toggle subscribes to live rendering and follows value changes. It unsubscribes when the toggle is off or the element leaves the page.
- `behaviour.3` Errors show after a short delay. The latest error shows, or a warning when there are no errors.
- `behaviour.4` The selector can turn the preview off.
- `behaviour.5` The editor takes focus on load.
- `behaviour.6` An empty value becomes no value when the field isn't required.

**Content** `[review]`

- `content.1` Without a placeholder, the editor shows an empty template.
- `content.2` The documentation link opens in a new tab.
- `content.3` Mismatch: the fallback error text `Unknown error` is a hard-coded English string.

**Accessibility** `[review]`

- `accessibility.1` The label is a paragraph and isn't linked to the editor.

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `template` selector type.
- `integration.2` Uses the connection from context to render templates.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-code-editor` and subscribes to template rendering. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                    | Reason                                     | By           |
| ------------- | ------------------------------------------- | ------------------------------------------ | ------------ |
| before record | A not found error on unsubscribe is ignored | The connection was probably already closed | code comment |
