---
component: Picture upload
element: ha-picture-upload
code:
  - src/components/ha-picture-upload.ts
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

# Picture upload

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Uploads or picks a picture, with an optional crop step. Uses `ha-file-upload` when empty.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **file upload**: an `ha-file-upload` with an image icon, shown when there is no value.
2. **select media link**: a button in the secondary text that opens the media browser.
3. **image**: the current picture.
4. **clear button**: a danger `ha-button` to remove the picture.

### Statements

**Function** `[review]`

- `function.1` Accepts PNG, JPEG and GIF files. Other types show an alert.
- `function.2` With crop on, opens the image cropper dialog before uploading.
- `function.3` With select media on, the user can also pick an existing image from the media browser.
- `function.4` With full media on, it fires `media-picked` with a media item. Otherwise it sets the value to an image URL and fires `change`.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Uploading: passed to the file upload. Fires `uploading-changed` at the start and end.
- `state.2` With a value, shows the picture and a clear button.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Labels, supported formats and the current image alt text are localised, with overrides.
- `content.2` Upload errors show the raw error text in an alert.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Opens the alert dialog, the image cropper dialog and the media browser dialog.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-file-upload` or the picture. Uploads through the image upload API.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
