---
component: Marquee text
element: ha-marquee-text
code:
  - src/components/ha-marquee-text.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Marquee text

## 1. Requirements

### Purpose

`[review]`

Marquee text keeps a single line readable in a fixed space, by scrolling it until the end is visible, pausing, and scrolling back. Text that fits does not move.

### Scope

`[review]`

Built on `LitElement`. Scrolls slotted text that is wider than its box back and forth.

### Out of scope

`[review]`

- Labels, buttons, or anything people need to read to get a task done.
- A long text of several lines.

### Anatomy

`[review]`

1. **container**: takes the full width available, and clips the text.
2. **text**: the single line, which moves inside the container.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Pause on hover: people can stop the text to read it. Without it, hover has no effect.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Text that fits doesn't move. Longer text scrolls to its end, pauses, scrolls back and pauses again.
- `behaviour.2` Scrolls the other way in right-to-left documents.
- `behaviour.3` With pause on hover, hovering or touching stops the scroll and leaving starts it again.
- `behaviour.4` Mismatch: the code restarts the animation when a `text` property changes, but there is no such property, so new slotted text keeps the old scroll distance.
- `behaviour.5` The animation runs even when reduced motion is asked for.
- `behaviour.6` Mismatch: the speed is documented in the code as distance per second, but the code moves the text a fixed step on each frame, so on a screen that refreshes faster than usual it scrolls faster.

**Content** `[review]`

- `content.1` Text doesn't wrap and can't be selected.
- `content.2` The text does not react to the pointer itself.

**Accessibility** `[review]`

- `accessibility.1` Marquee text is not focusable, and has no keyboard interaction. Pausing only works with a pointer or touch.
- `accessibility.2` Screen readers read the full text, not only the part that is visible.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that moves the text with a transform on each animation frame.

## 4. Usage

`[review]`

**When to use**

- Text that changes on its own and that people only glance at, like the title of the song that is playing in the media player dialog, or the date lines of the clock card.

**Use something else**

- Most other text. Moving text is harder to read and distracting, so it is the exception. Let text wrap, or cut it off with an ellipsis and show the full text somewhere else.
- A long text of several lines: faded content (`src/components/ha-faded.record.md`).

**Guidelines**

- Turn on pause on hover, so people can stop the text to read it. Every use in the frontend does. Don't leave the text moving with no way to stop it.
- Because the text keeps moving for people who asked for less motion, keep it for text that people only glance at.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                                     | By                |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [Marquee text](https://contributors.home-assistant.io/design/components/marquee-text/), contributors site commit `270b5a8` | contributors site |
