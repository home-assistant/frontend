---
component: Code editor
element: ha-code-editor
code:
  - src/components/ha-code-editor.ts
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

# Code editor

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `ReactiveElement` that hosts a CodeMirror editor, loaded on demand.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **editor**: the CodeMirror view with gutters and content.
2. **toolbar**: an `ha-icon-button-toolbar` inside the editor, with test, undo, redo, copy, find and replace, and fullscreen.
3. **lint gutter**: optional error and warning markers.
4. **completion info**: a popover next to the autocomplete list.
5. **key hover**: a tooltip that describes a YAML key, see `ha-code-editor-yaml-hover`.

### Statements

**Function** `[review]`

- `function.1` Edits YAML or Jinja text with highlighting, search, bracket closing and history.
- `function.2` Autocompletes Jinja, and optionally entities and icons.
- `function.3` Shows hover info for Jinja functions and their arguments.
- `function.4` With a YAML field schema, completes the keys and values of the YAML, describes a key on hover, and lints keys and values against the schema.

**Variants** `[review]`

- `variant.1` Mode: `yaml` (default) or another language.
- `variant.2` Line wrap: long lines wrap.
- `variant.3` Toolbar: on by default. Can show extra items and a test button.

**States** `[review]`

- `state.1` Read only: no editing and no autocomplete, but the content can be focused and scrolled.
- `state.2` Error: the gutters and content get an error border.
- `state.3` Fullscreen: the editor fills the window or the dialog.
- `state.4` Undo, redo and copy are only enabled when they can act.

**Behaviour** `[review]`

- `behaviour.1` Mod+S fires a save event.
- `behaviour.2` F11 enters fullscreen, Escape leaves it.
- `behaviour.3` Key presses don't bubble out of the editor.
- `behaviour.4` Focus asked for while CodeMirror loads is applied once it exists.
- `behaviour.5` The completion info is hidden on narrow screens.
- `behaviour.6` After a key is picked from the completions, the completions for its value open.
- `behaviour.7` Where the schema knows which values fit, the guesses of the entity autocomplete for YAML keys stay out of the way.
- `behaviour.8` While the YAML doesn't parse, the lint gutter only shows the syntax error, not schema warnings.

**Content** `[review]`

- `content.1` Toolbar labels and search phrases are translated.
- `content.2` Toolbar labels, the copied message and the YAML error text fall back to English when localisation isn't available. This is on purpose, see the decision log.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Tells a parent dialog to go fullscreen or back.
- `integration.2` Takes YAML errors from `ha-yaml-editor` and shows them in the lint gutter.
- `integration.3` Takes a YAML field schema from `ha-yaml-editor`. The automation, script, trigger, condition and action editors and the developer tools actions page pass one.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `ReactiveElement` that waits for the CodeMirror module before each update and creates the editor in its render root.
- Theme-facing custom properties are public API.
- With a YAML field schema, the lint gutter is fed by a CodeMirror linter that reports the YAML error and the schema diagnostics together, because `setDiagnostics` would replace the linter's results.
- Completions, hover and lint work on an outline of the document built from indentation (`src/resources/yaml_outline.ts`), because the Lezer YAML tree has no usable node after `key: ` or on an empty indented line.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                     | Reason                                                                                                                                                                                                                          | By           |
| ------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The bracket closing keymap comes before the default keymap   | So its Backspace runs before the default delete                                                                                                                                                                                 | code comment |
| before record | Read only also sets the state to read only                   | So commands like Tab can't change the content once it has focus                                                                                                                                                                 | code comment |
| before record | Read-only content is focusable                               | So it can be scrolled with the keyboard                                                                                                                                                                                         | code comment |
| before record | The toolbar is placed inside the CodeMirror element          | So it doesn't affect the position and size of the editor                                                                                                                                                                        | code comment |
| before record | YAML errors are passed in, not parsed again                  | The caller already has the error from its own parse                                                                                                                                                                             | code comment |
| 2026-12-18    | YAML completions, hover and lint read an indentation outline | The Lezer YAML tree has no usable node at the places completions are wanted. One outline keeps the three in agreement.                                                                                                          | code comment |
| before record | The editor is recreated when reconnected                     | It is destroyed on disconnect                                                                                                                                                                                                   | code comment |
| 2026-12-16    | English fallback when a translation is missing, on purpose   | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten  |
