---
component: Settings row
element: ha-settings-row
code:
  - src/components/ha-settings-row.ts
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

# Settings row

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. A row with a heading, a description and a control at the end.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **prefix**: slot before the heading, for example a checkbox.
2. **heading**: slot for the title. The `heading` CSS part wraps the heading and description.
3. **description**: slot for the second line, only shown when filled.
4. **content**: the default slot for the control.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Narrow: the control moves below the heading and the row gets a top divider.
- `variant.2` Slim: no padding and no minimum height.
- `variant.3` Three line: a taller minimum height.
- `variant.4` Empty: the content area is hidden.
- `variant.5` Mismatch: the style for not wrapping the heading uses the selector `body > *` without a dot, so it never matches and `wrap-heading` makes no difference.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The description wraps.

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that uses the Web Awesome slot controller to check for a description.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
