# Changelog

## Unreleased

- `hac-info-button`: icon button that opens help text, which can contain
  links, in a popover.

## 0.1.0-beta.0

First beta release.

- `hac-card`: card that groups related content, with an optional header and
  footer.
- `hac-spinner`: progress indicator for a task of unknown duration, named for
  screen readers.
- `hac-popover`: panel opened from a button, for content people read or
  interact with, like help text with links.
- Global registration (`@home-assistant/components/<element>`) and scoped
  registration for custom cards (`@home-assistant/components/<element>/scoped`
  with `ScopedElementsMixin` or `createScopedElementRegistry`).
- A custom elements manifest at
  `@home-assistant/components/custom-elements.json`.
