# Changelog

## Unreleased

- `hac-input-time`: field for a time of day with a segment each for hours,
  minutes, optional seconds and AM or PM, in 12 or 24 hours. Looks and
  validates like `hac-input`. On phones and tablets it opens the
  time picker of the device.
- `hac-input-duration`: field for a length of time with a segment for each
  unit, with optional days, seconds, milliseconds and sign.
- `hac-input-color`: color field with a swatch that opens the browser's color
  picker and the hex value to type or paste, like `hac-input`. Unlike the
  native color input, it can be empty. With `appearance="swatch"`, it is only
  the round swatch.

## 0.1.0

- `hac-info-button`: icon button that opens help text, which can contain
  links, in a popover.
- `hac-input`: text field with its label above the box, help text behind an
  (i), and a hint or error below. Takes part in forms like a native input.
- `hac-textarea`: text field for text over several lines, like `hac-input`.
  Can grow with the text up to a maximum height.
- `hac-input-credential`: text field for login forms, like `hac-input`, but
  rendered into its light DOM for password managers that can't fill in fields
  in a shadow root. Without a shadow root, it can't have slots or CSS parts.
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
