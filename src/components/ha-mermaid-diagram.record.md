---
component: Mermaid diagram
element: ha-mermaid-diagram
code:
  - src/components/ha-mermaid-diagram.ts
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

# Mermaid diagram

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Draws a Mermaid diagram from the text it holds. The markdown worker puts it in place of a `mermaid` code block, and `ha-markdown-element` loads it.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **diagram**: the SVG that Mermaid draws, shown when drawing works.
2. **error alert**: a warning `ha-alert` with Mermaid's error message, shown when drawing fails.
3. **source**: the diagram source as a code block, shown under the error alert.

### Statements

**Function** `[review]`

- `function.1` Reads the diagram source from its own text content when it is first added to the page.
- `function.2` Draws nothing when the source is empty.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Drawn: shows the SVG.
- `state.2` Error: shows a warning alert with the error message and the source as code.
- `state.3` Waiting: shows nothing until the first draw finishes.

**Behaviour** `[review]`

- `behaviour.1` Diagrams are drawn one at a time, in a shared queue.
- `behaviour.2` Drawn SVGs are cached by theme colours and source, so a diagram that is rendered again shows at once without a redraw.
- `behaviour.3` Draws again when the theme changes, and when the element is added back to the page.
- `behaviour.4` Only the latest draw is shown. An older draw that finishes later is dropped, and a draw for an element that left the page is skipped.
- `behaviour.5` Links in the diagram follow the markdown rules: addresses are rewritten by the parent `ha-markdown-element`, and links to other sites open in a new tab.
- `behaviour.6` A left click on a link to the app's own pages opens it in the app. A `#` link scrolls to the heading in the markdown. Clicks with a modifier key are left to the browser.
- `behaviour.7` Fires `content-resize` when the diagram or the error appears.
- `behaviour.8` The host scrolls sideways when the diagram is wider than its container.

**Content** `[review]`

- `content.1` Colours come from the theme: the boxes are the background tinted with the primary colour, with primary borders, primary text and secondary-text lines. The font is the element's own font.
- `content.2` The background takes a see-through card colour into account by mixing it with the page background.
- `content.3` The error message is shown in a monospace font, so Mermaid's pointer under the faulty line lines up.
- `content.4` The error title is localised. Without translations, like on the auth pages, the alert has no title.

**Accessibility** `[review]`

- `accessibility.1` Mermaid runs with strict security: the SVG is sanitised, HTML in labels is encoded and click handlers are off.

**Integration** `[review]`

- `integration.1` Reads the theme from the UI context and the card's computed colours, so card and view themes apply.
- `integration.2` The code block is transparent when the theme sets no code background colour.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `LitElement`. Loads Mermaid on demand and inserts its SVG output as HTML.
- Uses the dagre layout and the Mermaid `base` theme with colours computed from Home Assistant theme variables.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                           | Reason                                                                                                                                       | By             |
| ------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | Boxes are only lightly tinted with the primary colour              | So the text in them stays readable                                                                                                           | code comment   |
| before record | Drawn SVGs are cached per theme and source                         | A card that renders its markdown again, like on every template update, would otherwise redraw and flicker                                    | code comment   |
| before record | Diagrams are drawn one at a time                                   | Mermaid's options are global, so two diagrams with different theme colours would pick up each other's                                        | code comment   |
| before record | A queued diagram that is no longer wanted is skipped               | The template may have changed again, or the card left the page, while Mermaid loaded or drew earlier diagrams                                | code comment   |
| before record | Mermaid runs with strict security                                  | Templates can put entity names and states in the source                                                                                      | code comment   |
| before record | Mermaid's own error picture is turned off                          | The component shows its own error instead                                                                                                    | code comment   |
| before record | The dagre layout is used                                           | Mermaid 12 uses ELK by default, but ELK is copyleft and left out of the build                                                                | code comment   |
| before record | Mermaid draws in a hidden, fixed container                         | Drawn at the end of the body without a container, it could show below the app or make the page taller for a moment                           | code comment   |
| before record | The cache is filled before the next queued diagram starts          | So a waiting diagram with the same key can use it                                                                                            | code comment   |
| before record | A failed diagram doesn't stop the queue                            | The diagrams after it must still draw                                                                                                        | code comment   |
| before record | The source is read once per element                                | The markdown is rendered again as a whole when it changes                                                                                    | code comment   |
| before record | The diagram draws again whenever the themes are replaced           | That happens on a theme or dark mode switch, a new primary colour or a theme reload                                                          | code comment   |
| before record | The diagram draws again when the element is added back to the page | A card hidden by a visibility condition is taken off the page and the theme may have changed meanwhile. The cache makes this free otherwise. | code comment   |
| before record | Link rules are applied to the drawn SVG, not the cached one        | Mermaid's SVG links are not seen by `ha-markdown-element` or the app's link handling, and the cache keeps Mermaid's addresses                | code comment   |
| before record | App links in the diagram are handled by the component              | The app only handles HTML links, and these are SVG                                                                                           | code comment   |
| before record | Theme colours are read as computed values from this element        | Mermaid can't read `var()`, a theme can set colours in several formats, and reading from the element lets card and view themes apply         | code comment   |
| before record | The background mixes the card colour with the page colour          | Cards can be see-through, like in glass themes                                                                                               | code comment   |
| 2026-12-08    | Invalid CSS fixed                                                  | Fallback `none` changed to `transparent`, which keeps today's look                                                                           | matthiasdebaat |
