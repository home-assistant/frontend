---
component: Media item picker
element: ha-media-item-picker
code:
  - src/components/ha-media-item-picker.ts
figma: "[open]"
related:
  - src/components/ha-picture-upload.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Media item picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Picks a media item, optionally after picking a media player. Used for the media selector.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **entity picker**: an `ha-entity-picker` for the media player, hidden when it isn't needed.
2. **media card**: an outlined `ha-card` that acts as a button, with a thumbnail or icon and the title.
3. **delete button**: an `ha-icon-button` to clear the value, only with multiple.
4. **clear button**: a danger `ha-button` to clear the picture, only with image upload.
5. **manual form**: an `ha-form` for content ID and type, when the player can't browse.
6. **picture upload**: an `ha-picture-upload`, shown with image upload when there is no value.

### Statements

**Function** `[review]`

- `function.1` Activating the media card opens the media browser dialog to pick an item.
- `function.2` When the media player can't browse media, an alert explains this and a form asks for the content ID and type.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Required is on by default.
- `state.2` Disabled, or no player chosen: the card shows the disabled colour and ignores pointer input.
- `state.3` Mismatch: the disabled card keeps `tabindex="0"` and its key handler, and has no `aria-disabled`, so it can still be opened with the keyboard.

**Behaviour** `[review]`

- `behaviour.1` The entity picker is hidden when the selector accepts given media types, or when the context offers at most one entity.
- `behaviour.2` Changing the entity clears the picked media.

**Content** `[review]`

- `content.1` Without a value, the card shows a plus icon and a localised prompt. With a value it shows the title or the content ID.
- `content.2` The icon follows the media class of the item.

**Accessibility** `[review]`

- `accessibility.1` The media card has `role="button"`, can take focus and opens on Enter and Space.
- `accessibility.2` Its accessible name is the prompt or the item title.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that reads entity states from context to check whether the player can browse media.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
