---
component: Expansion panel
element: ha-expansion-panel
code:
  - src/components/ha-expansion-panel.ts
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

# Expansion panel

## 1. Requirements

### Purpose

`[review]`

An expansion panel hides a section behind a header, so people can open it when they need it. It keeps a screen short and calm: what most people need sits on the screen itself, and the rest waits in a panel.

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[review]`

- What people need to complete the task. If someone has to open the panel every time, the content should not be in a panel.

### Anatomy

`[review]`

1. **header**: the row people select to open or close the panel, the `summary` CSS part.
2. **chevron**: points down when closed, and turns up when open. At the end of the header, or at the start.
3. **leading icon**: optional icon at the start of the header.
4. **title**: the header text, or custom header content.
5. **event and icons**: optional content after the title. The icons are actions at the end of the header.
6. **content**: the section that opens and closes, the default slot, rendered only while expanded.
7. **container**: in the outlined variant, a border and rounded corners around the whole panel.
8. **secondary text**: optional, a short line below the title.

### Statements

**Function** `[review]`

- `function.1` Opens or closes a section when people select its header.

**Variants** `[review]`

- `variant.1` Outlined: a border around the panel.
- `variant.2` Left chevron: the chevron is at the start.
- `variant.3` No collapse: no chevron, cannot be toggled and not focusable.
- `variant.4` Outlined: the panel also gets rounded corners, so it reads as one block next to other fields.
- `variant.5` Secondary text: a line below the title gives a short summary, like the current value or why someone would open it.
- `variant.6` Open by default: the panel is open from the start.
- `variant.7` Always open: with no collapse and open from the start, the panel is a section that looks like a panel but always stays open.

**States** `[review]`

- `state.1` Expanded: the chevron is turned and the content is shown.
- `state.2` Focused: the header gets a fill.
- `state.3` Closed: only the header shows.
- `state.4` Keyboard focus: the chevron also gets a round neutral fill.

**Behaviour** `[review]`

- `behaviour.1` The height animates when opening and closing.
- `behaviour.2` Fires an event before and after the expanded state changes.
- `behaviour.3` Clicks and key presses that were already handled by slotted content do not toggle the panel.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The summary has the button role with `aria-expanded`. Enter and Space toggle it.
- `accessibility.2` The content is a region labelled by the summary and hidden from assistive tech while collapsed.
- `accessibility.3` Mismatch: the summary points to `sect1` with `aria-controls`, but no element has that id.
- `accessibility.4` Tab moves focus to the header. A panel that is always open is skipped.
- `accessibility.5` The header is as wide as the panel, and tall enough to be an easy target.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with its own layout.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- Advanced options in a form.
- The optional fields of a dialog (`src/components/ha-dialog.record.md`).
- A group of filters.

**Use something else**

- A set of rows that open something else: a list (`src/components/list/ha-list-base.record.md`).

**Guidelines**

- Keep the title short, and say what is inside: **Advanced settings**, **Areas**, **Network**.
- Use an outlined panel in a form or a dialog, next to other fields, like the expandable section of a form and the card editors. Use no outline in a list of panels, like the filter panes and the card picker.
- The filter panes on the configuration pages put the chevron at the start, with a count of active filters and a button to clear them in the header.

## 5. Decision log

| Date          | Decision                                           | Reason                                                                                                                           | By                |
| ------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | When expanding, it waits a render before measuring | To allow for dynamic content to be rendered                                                                                      | code comment      |
| before record | Migrated from the contributors site                | [Expansion panel](https://contributors.home-assistant.io/design/components/expansion-panel/), contributors site commit `270b5a8` | contributors site |
