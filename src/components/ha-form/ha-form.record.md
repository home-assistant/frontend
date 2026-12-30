---
component: Form
element: ha-form
code:
  - src/components/ha-form/ha-form.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Form

## 1. Requirements

### Purpose

`[review]`

A form turns a schema into a form. The schema is a list of fields, each with a name and the kind of value it holds. The form picks the right control for each field, lays the fields out, and gives back the data as one object, keyed by the field names. It is used all over Home Assistant: in the config flows of integrations, the options of helpers, the visual editors of dashboard cards, and the settings of automations and scripts. The forms of config flows come from the integration, as a schema the backend sends.

### Scope

`[review]`

Built on `LitElement`. Renders a list of fields from a schema.

### Out of scope

`[review]`

- A single control that does its own thing, like a switch that applies a setting right away.

### Anatomy

`[review]`

1. **root**: the column of fields.
2. **form error**: optional `ha-alert` at the top for the base error, an error about the whole form.
3. **field error or warning**: optional error or warning `ha-alert` right above the field it is about.
4. **field**: the control for one value, with its label and helper. An `ha-selector` for a selector schema, which is most fields, or an `ha-form-<type>` element.
5. **grid**: optional, fields next to each other, an `ha-form-grid`.
6. **expandable section**: optional, fields under a header that opens and closes, an `ha-form-expandable`.
7. **section**: optional, fields under a title that are always visible, an `ha-form-section`.

### Statements

**Function** `[review]`

- `function.1` Builds a form from a schema and keeps the data of all fields in one object.

**Variants** `[review]`

- `variant.1` Selector fields: almost every field is a selector, a short description of the value, like "an entity from the light domain" or "a number between 0 and 100". The selector picks the control.
- `variant.2` Required field: the field gets a required marker.
- `variant.3` Default: the form shows it only as the placeholder of an optional field, and doesn't put it in the data. In a config flow, the backend fills in the default when the field is missing.
- `variant.4` Field on a condition: a field that only matters when another field has a certain value, like a username that only matters once authentication is turned on.
- `variant.5` Older field types: before selectors, the form had its own field types. It still renders them. They mostly come from config flows, where the backend still sends them.

**States** `[review]`

- `state.1` Disabled: passed to every field. A field can also be disabled on its own.
- `state.2` A field shows an error alert, or a warning alert when it has no error.

**Behaviour** `[review]`

- `behaviour.1` Field elements are loaded on demand by schema type.
- `behaviour.2` Fields hidden by schema conditions are left out.
- `behaviour.3` A change in any field is merged into the data, and the form fires `value-changed` with the whole data.
- `behaviour.4` Validity checks every visible field and focuses the first invalid one.
- `behaviour.5` A required field without its own validity check is valid when it has a value. Boolean and constant fields are always valid.
- `behaviour.6` An optional selector field shows its default as a placeholder.
- `behaviour.7` An error about the whole form shows at the top. An error or warning about a field shows right above that field.
- `behaviour.8` There are no warnings for the whole form.
- `behaviour.9` The value of a hidden field no longer counts for the conditions of other fields.

**Content** `[review]`

- `content.1` Without a label function, a field's label is its name.
- `content.2` A list of errors shows as a bulleted list.
- `content.3` Every field gets a label, and can get help text below it. Both come from the translations.
- `content.4` The values inside a field, like the options of a select, are translated too.

**Accessibility** `[review]`

- `accessibility.1` Focus is delegated into the form.
- `accessibility.2` The form adds no keys of its own. Each field handles its own keyboard input.
- `accessibility.3` Tab moves through the fields in the order of the schema.
- `accessibility.4` Each field is announced by its own label.
- `accessibility.5` Errors and warnings that appear on a form that is already open are read out right away by most screen readers, but they are not linked to their field.

**Integration** `[review]`

- `integration.1` Field context merges the form context, the selector's context and the field's own context, where the field wins.
- `integration.2` Subclasses can change the field element names and add properties for every field.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-selector` or `ha-form-<type>` elements and `ha-alert`. No custom properties of its own.

## 4. Usage

`[review]`

**When to use**

- A form with more than a field or two. It takes less code, and the form looks and behaves like every other form in Home Assistant: same spacing, same controls, same validation.
- Settings that are saved together, like the options of a helper or the editor of a card.

**Use something else**

- A single control that does its own thing, like a switch that applies a setting right away: use that component directly, like a switch (`src/components/ha-switch.record.md`) or an input (`src/components/input/ha-input.record.md`).

**Guidelines**

- Make fields optional when that makes sense, and give them a sensible default. A good default helps people, without getting in the way of those who want something else.
- Give every field a proper label, helper text where it helps, and clear validation feedback.
- Say in an error what went wrong, and what people can do about it. Avoid vague errors, like **Invalid input**.
- Give every field a translated label. A field name is a key like `scan_interval`, and is not translated. That is fine for a quick test, not for people.
- In new forms, use selectors (`src/components/ha-selector/ha-selector.record.md`), not the older field types.

## 5. Decision log

| Date          | Decision                                                                       | Reason                                                                                                       | By                        |
| ------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------- |
| before record | The `value-changed` listener is attached when the shadow root is created       | So no event from a field is missed                                                                           | code comment              |
| before record | Migrated from the contributors site                                            | [Form](https://contributors.home-assistant.io/design/components/form/), contributors site commit `270b5a8`   | contributors site         |
| 2026-12-05    | The default is only a placeholder; the backend fills it in for a missing field | Design review of #56520: the code is the source of truth; checked against the flow schema validation in core | Matthias (matthiasdebaat) |
