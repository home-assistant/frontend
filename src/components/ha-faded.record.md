---
component: Faded
element: ha-faded
code:
  - src/components/ha-faded.ts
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

# Faded

## 1. Requirements

### Purpose

`[review]`

Faded content shows the first lines of a long text, and fades the rest out at the bottom. Selecting the text shows all of it. The first lines tell people whether they want to read on.

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[review]`

- Anything people need, like a warning or an action. Keep it outside the fade.

### Anatomy

`[review]`

1. **container**: cuts the content off at the faded height, and receives the selection that opens it.
2. **content**: the elements in the default slot.
3. **fade**: a mask over the container that goes from fully visible to transparent toward the bottom.

### Statements

**Function** `[review]`

- `function.1` Cuts long content off at a set height and fades it out.

**Variants** `[review]`

- `variant.1` Height: the content is cut off at a default height, which can be changed.

**States** `[review]`

- `state.1` Faded: the pointer turns into a hand over the content.

**Behaviour** `[review]`

- `behaviour.1` Clicking the faded content shows all of it.
- `behaviour.2` Content only slightly taller than the faded height is shown in full.
- `behaviour.3` Rechecks the height when slotted content fires a content-resize event.
- `behaviour.4` Opened content fades again when a content resize measures it as too tall. Clicking it opens it again. There is no control to collapse it.
- `behaviour.5` Mismatch: a content resize can fade content that was already opened, so people have to open it again.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the content can only be expanded with a click. It has no role, focus or keyboard handling.
- `accessibility.2` Screen readers can read the full text, even while it is faded.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with a mask on a container. No custom properties of its own.

## 4. Usage

`[review]`

**When to use**

- Text that is optional reading, like release notes or a long description.

**Use something else**

- Content that needs to be opened and closed by everyone, including keyboard users: an expansion panel (`src/components/ha-expansion-panel.record.md`).
- A single line that is too long: marquee text (`src/components/ha-marquee-text.record.md`), or let it wrap.

**Guidelines**

- Put optional reading behind the fade. Don't hide a warning or an action people need behind it.

## 5. Decision log

| Date          | Decision                                                               | Reason                                                                                                       | By                        |
| ------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------- |
| before record | It listens for content-resize on the slot                              | `ha-markdown-element` fires it when rendering is complete                                                    | code comment              |
| before record | Migrated from the contributors site                                    | [Faded](https://contributors.home-assistant.io/design/components/faded/), contributors site commit `270b5a8` | contributors site         |
| 2026-12-05    | Opened content can fade again after a content resize, as the code does | Design review of #56520: the code is the source of truth                                                     | Matthias (matthiasdebaat) |
