---
component: Entity content
element: ha-entity-content
code:
  - src/components/entity/ha-entity-content.ts
figma: "[open]"
related:
  - src/components/entity/ha-entity-content-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity content

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows one line of text about an entity, built from an ordered list of parts: names, the state, attributes and custom text.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **parts**: the values, in order, as inline text.
2. **separators**: the text between two parts.

### Statements

**Function** `[review]`

- `function.1` Shows the parts of the content in order, each with its current value for the entity.
- `function.2` A content that is a single text shows as is.

**Variants** `[review]`

- `variant.1` Default content: name, state or none. It sets what shows when no content is set.

**States** `[review]`

- `state.1` Without content and without default content, nothing shows.
- `state.2` An empty content, or `false`, shows nothing.
- `state.3` Renders nothing until the entity state and the formatters are available.

**Behaviour** `[review]`

- `behaviour.1` The default name is the entity's name as shown elsewhere in the app.
- `behaviour.2` The default state depends on the entity's domain, for example the brightness for a light.
- `behaviour.3` A part without a value is left out, with its separator.
- `behaviour.4` When every attribute of the content is empty and the content has no state, the state takes the place of the first attribute.
- `behaviour.5` When the content has the device name, an entity name equal to the device name is left out.
- `behaviour.6` A state variant that doesn't exist for the entity's domain counts as an empty attribute.
- `behaviour.7` With the dash option, a state that is unavailable or unknown shows as a dash.
- `behaviour.8` With the tooltip option, a date or time shows its full date and time in a tooltip.

**Content** `[review]`

- `content.1` Names and custom texts next to each other are separated by a space.
- `content.2` Other parts are separated by a middle dot.
- `content.3` A custom text that ends with an opening sign, or is followed by a closing sign, gets no separator on that side.
- `content.4` A custom text that starts or ends with a sign or a space gets a single space on that side.
- `content.5` Dates and times show as relative times that keep up to date, or in the given time format.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Gets formatters and localisation from context, not from `hass`.
- `integration.2` Renders in the light DOM, so it takes the text styles of its parent.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` without shadow root. Each value is rendered by the functions in `render-entity-value.ts`, shared with `state-display`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
