---
component: Media player browser
element: ha-media-player-browse
code:
  - src/components/media-player/ha-media-player-browse.ts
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

# Media player browser

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Browses the media of a media player or of the local media sources, and lets the user play or pick an item.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **header**: the search or filter row, and the current item's thumbnail, title, media class and play or pick button.
2. **search row**: a search field, a media class filter dropdown and a search button.
3. **filter row**: a field that filters the shown items.
4. **grid**: cards with a thumbnail or icon, an optional play button and the title with a tooltip.
5. **list**: `ha-media-player-browse-list-item` rows in `ha-list-virtualized`.
6. **not shown row**: counts items the source left out.
7. **manual entry**: `ha-browse-media-manual` for the manual source.
8. **text to speech**: `ha-browse-media-tts` for text to speech sources.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Action: play or pick, which sets the icons and labels.
- `variant.2` Layout: grid or list, from the item's media class unless the caller prefers one.
- `variant.3` Dialog: sizes itself for a dialog.
- `variant.4` Narrow: set by the component from its width. The pick button moves over the thumbnail.

**States** `[review]`

- `state.1` Loading and searching: a spinner.
- `state.2` Error: a localised error alert.
- `state.3` Empty: no items, no search results or no filter matches. The local media root points to the add button instead.
- `state.4` Scrolled: set while the content is scrolled past the header.

**Behaviour** `[review]`

- `behaviour.1` Search shows when the source can search. It runs on Enter or the search button. Emptying the field goes back to browsing.
- `behaviour.2` A media class filter refines search results.
- `behaviour.3` Folders with many items get a filter field when their source can't search. It ignores case and accents.
- `behaviour.4` With accepted types, items that can't be played are left out. Folders stay.
- `behaviour.5` In pick mode the root gets a manual entry item.
- `behaviour.6` Going to a parent or child reuses loaded items. When the player changes, it tries the same path and falls back to the root.
- `behaviour.7` Clicking an item opens or plays it. Its play button plays without opening.
- `behaviour.8` Fires events when the user browses and when media is picked.
- `behaviour.9` A refresh updates the item only while the browser is still showing the same path on the same player.

**Content** `[review]`

- `content.1` Media class names and messages are localised.

**Accessibility** `[review]`

- `accessibility.1` Play buttons are `ha-icon-button` with localised labels.
- `accessibility.2` Mismatch: the narrow pick button over the thumbnail is icon only. Its name comes only from `title`.
- `accessibility.3` Mismatch: grid items open on click but aren't focusable and have no role, so the keyboard only reaches their play buttons.
- `accessibility.4` Mismatch: grid title tooltips are linked by ids made from the title, which repeat when titles repeat.

**Integration** `[review]`

- `integration.1` Used by the media browser panel and dialog. It marks the panel as ready after its first load.
- `integration.2` Callers can set its maximum height and item size with custom properties.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

Both browser and Companion-native local targets browse and search Media Sources,
not server-side media-player entities.

`[review]`

A `LitElement` with `lit-virtualizer` for the grid and `ha-list-virtualized` for the list. The grid measures one rendered card for the row height so the thumbnail can scale while the title and its padding keep their size.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                  | Reason                                                                                          | By           |
| ------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------ |
| before record | The header is measured again across frames                | The search input sizes asynchronously, so one measurement can be too small and clip the content | code comment |
| before record | The media class filter only refines results already shown | Before a search has run, it is kept for the next search                                         | code comment |
| before record | Results are cleared before a search                       | So stale data isn't shown while searching or on error                                           | code comment |
| before record | Late search responses are ignored                         | A newer search may have started, or the user navigated away                                     | code comment |
| before record | Embedded media sources search themselves                  | A player's tree can embed media sources, and everything else uses ids only the entity knows     | code comment |
| before record | The list scroll is observed once the list has rendered    | The list scrolls inside its virtualiser, which only exists then                                 | code comment |
| 2026-12-08    | Virtualized grid and list wait until the dialog is shown  | Wait for the dialog's opening scale animation to finish so the virtualizer measures unscaled    | #56667       |
