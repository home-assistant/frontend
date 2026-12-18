---
component: Timeline
element: ha-timeline
code:
  - src/components/trace/ha-timeline.ts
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

# Timeline

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. One entry of a vertical timeline: an icon with a line down to the next entry, and content.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: a circle by default.
2. **line**: down to the next entry.
3. **content**: the default slot.
4. **more link**: shows the extra items.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Label: no icon, italic text, for notes between entries.
- `variant.2` Raised: a larger icon.
- `variant.3` Not enabled: a faded icon.
- `variant.4` Last item: no line.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Extra items are hidden behind a show more link. With only one extra item, it shows it right away.
- `behaviour.2` Entries that aren't last get a minimum height and space below. The last entry doesn't.

**Content** `[review]`

- `content.1` The show more link is localised with the count.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Only used by `hat-trace-timeline`. The link text comes from the automation trace translations.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with its own layout.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                             | Reason                                                                                                 | By             |
| ------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------ | -------------- |
| before record | A single extra item shows right away | A show more link for one item isn't worth it                                                           | code comment   |
| 2026-12-15    | Style that never applied fixed       | The styles now check `last-item`, and `lastItem` is reflected, so the last entry loses the extra space | matthiasdebaat |
