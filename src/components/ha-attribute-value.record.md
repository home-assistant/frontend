---
component: Attribute value
element: ha-attribute-value
code:
  - src/components/ha-attribute-value.ts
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

# Attribute value

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that shows the formatted value of an entity attribute.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows an entity attribute value, formatted for the user's locale.

**Variants** `[review]`

- `variant.1` Hide unit: shows the value without its unit.

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` An HTTP or HTTPS address shows as a link that opens in a new tab.
- `content.2` Objects and lists of objects show as YAML.
- `content.3` Option lists, like effects or modes, show translated and joined with a comma.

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

A `LitElement` that uses the formatters from context and loads `js-yaml` on demand. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
