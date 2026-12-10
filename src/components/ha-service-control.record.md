---
component: Action control
element: ha-service-control
code:
  - src/components/ha-service-control.ts
figma: "[open]"
related:
  - src/components/ha-service-picker.record.md
  - src/components/ha-settings-row.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Action control

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Edits an action call: the action, its target and its data fields.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **action picker**: an `ha-service-picker`, can be hidden.
2. **description**: the action description and a help link to its documentation, can be hidden.
3. **target**: an `ha-selector` for the target, or an `ha-entity-picker` for older actions.
4. **fields**: one `ha-settings-row` per field with a name, a Markdown description and an `ha-selector`.
5. **optional checkbox**: an `ha-checkbox` before optional fields.
6. **sections**: `ha-expansion-panel` elements for grouped fields, with a section icon.
7. **YAML editor**: an `ha-yaml-editor` for the data, when the fields have no selectors.
8. **errors**: `ha-input-helper-text` below the target and each field, and a list at the end.

### Statements

**Function** `[review]`

- `function.1` Fires `value-changed` with the action, target and data.
- `function.2` When the action changes, field defaults are filled in.
- `function.3` Entity, device and area IDs in the data are moved to the target.
- `function.4` When a new action is picked, hidden fields get no default.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Disabled is passed to the picker, target, checkboxes and selectors. The YAML editor becomes read-only.
- `state.2` Optional fields are disabled until their checkbox is checked or they have a value.
- `state.3` Sections are expanded unless the action collapses them, and always when a field in them has an error.

**Behaviour** `[review]`

- `behaviour.1` Fields are only shown when an entity in the target supports them, by feature or attribute. With a template target, this check is skipped, but `behaviour.6` still applies.
- `behaviour.2` A field with a template switches to a template or object selector and keeps it until the field is cleared.
- `behaviour.3` Clicking a field name or description toggles its checkbox.
- `behaviour.4` In narrow mode, fields stack below their name, except switches. Target-like selectors always stack.
- `behaviour.5` Errors for fields that aren't shown are listed at the end with the field key.
- `behaviour.6` A field or section with a `visible` condition is hidden while the condition does not match the other fields' values. A condition that reads a field holding a template is ignored.
- `behaviour.7` When an edit hides a field, its value is removed from the data.
- `behaviour.8` When an edit shows a required field again, its default is restored.
- `behaviour.9` Values of hidden fields in an existing action are kept when it is loaded, and removed at the next edit of a field.

**Content** `[review]`

- `content.1` Action, field and section names and descriptions are localised from the integration's translations, with the action's own text as a fallback.
- `content.2` Field descriptions are rendered as Markdown.

**Accessibility** `[review]`

- `accessibility.1` Optional checkboxes are labelled with the field name.
- `accessibility.2` Mismatch: the help `ha-icon-button` is inside a link, so a button is nested in a link.

**Integration** `[review]`

- `integration.1` Reads actions, entity states, registries, translations and the Home Assistant version from context. Still takes `hass` to pass to its selectors and pickers, because a field can use any selector.
- `integration.2` Loads the integration manifest for the documentation link.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-selector` for each field from the action's description.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                        | Reason                                                                                 | By           |
| ------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------- | ------------ |
| before record | Switches stay beside their label in narrow mode | A switch fits next to its label, even when the editor is narrow                        | code comment |
| before record | Errors from loading the manifest are ignored    | It probably has bad JSON                                                               | code comment |
| before record | Every field has a wrapper                       | So the selector isn't rebuilt when its error comes or goes                             | code comment |
| before record | Errors without a field are listed at the end    | For example of a field no target supports, or of a target the action has no picker for | code comment |
