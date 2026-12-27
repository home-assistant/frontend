---
component: Skeleton overlay
element: ha-skeleton-overlay
code:
  - src/components/skeleton/ha-skeleton-overlay.ts
figma: "[open]"
related:
  - src/components/skeleton/ha-skeleton.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Skeleton overlay

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Shows a skeleton read from its own content while that content loads.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **content**: the slotted content.
2. **skeleton layer**: covers the content while loading, with one `ha-skeleton` piece per line of text, icon, image, control or drawing.
3. **custom skeleton**: optional skeleton of your own, used instead of reading one.

### Statements

**Function** `[review]`

- `function.1` Stands in for its content while it loads, and fades the content in when it has loaded.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Loading: while set, or while anything inside has said it is loading and not yet that it has finished.
- `state.2` Before the first reading or under a custom skeleton, the whole content is hidden. Otherwise only the parts that have a piece are hidden.
- `state.3` With nothing to read yet, one plain skeleton fills it.
- `state.4` Off screen, the pieces don't animate.
- `state.5` The skeleton fades in once loading has lasted 500ms, so a quick load shows the content without it. Where `--ha-skeleton-overlay-appear` is `none`, it shows at once.

**Behaviour** `[review]`

- `behaviour.1` Content says it is loading with a `skeleton-loading` event, which stops at the nearest overlay.
- `behaviour.2` The skeleton is read again when the content or its size changes, or when refresh is called.
- `behaviour.3` Content that is removed or moved out stops counting as loading.
- `behaviour.4` When loading ends, each part fades in to its own opacity or colour, at once with reduced motion.
- `behaviour.5` Nested overlays can hide the same element. Only the last one to let go puts it back.
- `behaviour.6` Elements can change how they are read or be left out with `data-skeleton`.
- `behaviour.7` With a `skeleton-key`, the overlay remembers the height its content settles at, per width, and holds it while loading next time. The height is looked up again when the width changes.
- `behaviour.8` While `estimating`, content with no height of its own holds the latest height remembered under `skeleton-type-key`, else `estimatedHeight`.
- `behaviour.9` Content that settles into a new size, or finishes loading, fires a `skeleton-settling` event that goes on to any overlay around it, which remembers its size again.

**Content** `[review]`

- `content.1` The skeleton follows the host's corner radius.
- `content.2` Text and icons on a dark bar over a picture use lighter pieces.
- `content.3` The loading label falls back to English before translations have loaded.

**Accessibility** `[review]`

- `accessibility.1` While loading, the content is inert, so it can't be focused, used or read out.
- `accessibility.2` The skeleton layer has the progress bar role and a localised "Loading" label.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that reads the content with `extractSkeleton` in `common/dom/extract-skeleton.ts`, hides parts with inline styles and renders `ha-skeleton` pieces. Remembered heights are stored by `skeleton-sizes.ts` in local storage. The only custom property to set is `--ha-skeleton-overlay-appear`, set to `none` to show the skeleton at once.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                           | Reason                                                                                                           | By           |
| ------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | The first overlay to hide an element notes its real value, and only the last to let go restores it | Overlays nest, like a stack card's cards, and neither should keep the other's hidden value as the one to restore | code comment |
| before record | Transitions are held off while parts are hidden                                                    | So a part hides at once rather than easing out from under its skeleton                                           | code comment |
| before record | The loading event is heard on the host, not the slot                                               | So content that says it is loading as it connects, before the first render, is heard                             | code comment |
| before record | The skeleton is only measured when loading starts, not after every update                          | Measuring after every update would run each frame for content that animates, like a spinner                      | code comment |
| before record | Content is shown, read and hidden again in one frame                                               | So the skeleton matches how the content really looks, without flicker                                            | code comment |
| before record | The loading label falls back to English                                                            | Named like `ha-spinner`, which also falls back to English before translations have loaded                        | code comment |
| before record | The content is inert while loading, frames included                                                | So it can't be focused, used or read out, like a card that takes clicks                                          | code comment |
| before record | Sources are checked on every measure                                                               | Removing content deep inside a card fires no slot change                                                         | code comment |
