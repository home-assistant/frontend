---
component: File selector
element: ha-selector-file
code:
  - src/components/ha-selector/ha-selector-file.ts
figma: "[open]"
related:
  - src/components/ha-file-upload.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# File selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Renders `ha-file-upload` with a file icon.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Uploading: shown while a file uploads or is removed.

**Behaviour** `[review]`

- `behaviour.1` Picking a file uploads it at once. The value is the file ID from the server.
- `behaviour.2` A failed upload shows an alert dialog with the reason.
- `behaviour.3` Removing the file deletes it on the server and sets the value to an empty string.
- `behaviour.4` Accepted file types come from the selector.

**Content** `[review]`

- `content.1` Shows the file name, or a localised unknown file text when the name isn't known.
- `content.2` The helper text is shown as the supported files text.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `file` selector type.
- `integration.2` Uses the API from context to upload and remove files.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-file-upload` and handles upload and removal. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                    | Reason                       | By           |
| ------------- | --------------------------- | ---------------------------- | ------------ |
| before record | A failed removal is ignored | The file is cleaned up later | code comment |
