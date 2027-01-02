---
component: Code editor YAML hover
element: ha-code-editor-yaml-hover
code:
  - src/components/ha-code-editor-yaml-hover.ts
figma: "[open]"
related:
  - src/components/ha-code-editor.record.md
  - src/components/ha-code-editor-jinja-hover.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Code editor YAML hover

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Internal part of `ha-code-editor`, not for direct use. Only created by the YAML completion helper in `src/resources/yaml_ha_completions.ts`, as the hover tooltip for a key the YAML field schema describes.

### Out of scope

`[review]`

- Values. Entity, device, area, floor and label IDs get the tooltip of the Jinja argument hover instead.

### Anatomy

`[review]`

1. **key**: the name of the key in bold, in the code font.
2. **required badge**: optional, when the key is required.
3. **type badge**: optional, the type of the selector of the key.
4. **description**: optional text below the header.
5. **example**: optional example value, in the code font.
6. **default**: optional default value, in the code font.

### Statements

**Function** `[review]`

- `function.1` Describes what a key is for, whether it is required, and what it takes.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` The description and labels are translated. The labels fall back to English when no localize callback is passed, like the other parts of the code editor.
- `content.2` The type badge shows the selector type as written in YAML, such as `entity`, and is not translated.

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

A `LitElement` with its own layout, matching `ha-code-editor-jinja-hover`. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
