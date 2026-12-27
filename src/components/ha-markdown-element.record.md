---
component: Markdown element
element: ha-markdown-element
code:
  - src/components/ha-markdown-element.ts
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

# Markdown element

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `ReactiveElement`, not `LitElement`. Renders Markdown into its own light DOM. Usually used through `ha-markdown`, which styles it.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Renders Markdown with GitHub flavour through a worker, with options for line breaks, SVG and data URLs.
- `function.2` GitHub alert blockquotes (note, tip, important, warning, caution) become `ha-alert` elements of the matching type.
- `function.3` `ha-alert`, `ha-qr-code`, `ha-icon`, `ha-svg-icon` and `ha-mermaid-diagram` in the content are loaded when they appear.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Links to another host open in a new window, without referrer or opener.
- `behaviour.2` Images can load lazily, and fire `content-resize` when they load.
- `behaviour.3` Fires `content-resize` after each render.
- `behaviour.4` Clicking a `#` link scrolls to the matching heading in the content and moves focus there. Clicks with a modifier key, or on links with another target, are left to the browser.
- `behaviour.5` With caching on, the rendered HTML is kept when the element is removed and shown again straight away when the same content comes back.

**Content** `[review]`

- `content.1` Footnote labels are localised. Without translations they are in English.
- `content.2` Relative URLs are only allowed when a URL rewrite function is given.

**Accessibility** `[review]`

- `accessibility.1` A heading reached through a `#` link gets focus without being added to the Tab order.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `ReactiveElement` that renders into itself with `unsafeHTML`. The Markdown is rendered in a worker.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                            | Reason                                                                                                | By           |
| ------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------ |
| before record | Links can have their URLs rewritten                                                 | Some content, like a README, has relative addresses that belong elsewhere                             | code comment |
| before record | Footnote labels fall back to English                                                | Without translations, like on the auth pages, the worker uses English                                 | code comment |
| before record | External links get `noreferrer noopener`                                            | To protect the referrer and deny access to `window.opener`, for security                              | code comment |
| before record | The first line of an alert blockquote is trimmed when breaks are off                | Without breaks the first line isn't treated as its own line                                           | code comment |
| before record | `#` links are handled by the element                                                | The content is in a shadow root, so the browser can't scroll to it and the app would navigate instead | code comment |
| before record | `#top` scrolls to the top of the content                                            | Browsers treat `#top` as the top of the page, and READMEs use it that way                             | code comment |
| before record | Focus moves to the link target                                                      | Like the browser does, so Tab carries on from the target                                              | code comment |
| before record | Link targets are looked up with and without the `user-content-` prefix and decoding | So links like `#Setup` find their heading, like on GitHub                                             | code comment |
