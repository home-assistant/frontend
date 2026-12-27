---
component: Serial port selector
element: ha-selector-serial_port
code:
  - src/components/ha-selector/ha-selector-serial-port.ts
figma: "[open]"
related:
  - src/components/ha-generic-picker.record.md
  - src/components/input/ha-input.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Serial port selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-generic-picker` with grouped serial ports, or `ha-input` for manual entry.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **picker**: ports in sections, with an enter manually item at the end.
2. **row**: an icon for the port type, a headline and supporting lines.
3. **manual field**: a text field with a button back to the list.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Picker: when the user is an admin, the USB integration is loaded and ports have loaded.
- `variant.2` Text field: otherwise, or after picking enter manually.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Ports load once on first render and again every few seconds while the picker is open.
- `behaviour.2` Sections in order: recommended, serial proxy, integration, USB, embedded, unnamed, not recommended.
- `behaviour.3` A port is recommended when an integration that matches it is the integration in the context or an extra domain from the selector. A port that only matches other integrations is not recommended.
- `behaviour.4` Search runs within each section.
- `behaviour.5` Enter manually clears the value and moves focus to the text field.
- `behaviour.6` Back to the list picks the first port.
- `behaviour.7` For a serial proxy port, the value shows the device and area too.

**Content** `[review]`

- `content.1` Recommended rows are highlighted. Not recommended rows are dimmed and say which integrations use the port.
- `content.2` Mismatch: the `S/N: ` prefix for the serial number is a hard-coded English string.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `serial_port` selector type.
- `integration.2` Reads the integration domain from the context, set by config and options flows.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that loads serial ports through the API from context and renders `ha-generic-picker` with its own row renderer, or `ha-input`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                 | Reason                                                                                               | By           |
| ------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ------------ |
| before record | The context's `domain` is used for recommendations, not the flow handler | In options flows the handler is the config entry ID, while `domain` is always the integration domain | code comment |
| before record | Focus moves to the text field one frame later                            | The picker popover must close and restore focus first                                                | code comment |
