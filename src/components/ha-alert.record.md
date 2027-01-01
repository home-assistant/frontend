---
component: Alert
element: ha-alert
code:
  - src/components/ha-alert.ts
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

# Alert

## 1. Requirements

### Purpose

`[review]`

An alert draws attention to a short, important message on the page itself. It doesn't block anything: people can read it and carry on. Its type, shown by a colour and an icon, tells how serious the message is.

### Scope

`[review]`

A `LitElement` with its own layout.

### Out of scope

`[review]`

- A decision someone must make before they can continue. That is a dialog.
- A short label or status next to something else. That is a badge.
- Extra help that only shows on hover. That is a tooltip.

### Anatomy

`[review]`

1. **icon**: the type icon, or the `icon` slot.
2. **title**: optional bold text above the message.
3. **message**: the default slot.
4. **action**: the `action` slot, or a dismiss button.
5. **container**: the tinted background layer in the type colour.

### Statements

**Function** `[review]`

- `function.1` Shows a message on the page without blocking what someone is doing.

**Variants** `[review]`

- `variant.1` Type: `info` (default), `warning`, `error`, `success`.
- `variant.2` Narrow: the action moves below the message.
- `variant.3` Each type has its own colour and icon.
- `variant.4` Error is for something that went wrong. Warning is for something that needs attention or could go wrong. Info is for useful context, like a tip or a change to be aware of. Success is for something that worked as intended.
- `variant.5` With a title: a bold line above the message.
- `variant.6` The action can be a dismiss button or an action of the page's own, like a button to undo.

**States** `[review]`

- `state.1` Dismissable: shows a close button. The alert doesn't hide itself, it only fires an event.
- `state.2` Without a title, the icon is centred.
- `state.3` The alert has no hover, focus or pressed state of its own. Only the action inside it has those.
- `state.4` With a title, the icon lines up with the title.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Long words in the message wrap anywhere.
- `content.2` A slotted list has no extra margin.
- `content.3` The action keeps its full width, so a button label stays on one line. The message wraps in the space that is left.

**Accessibility** `[review]`

- `accessibility.1` Every type has the `alert` role, so it is announced when it appears.
- `accessibility.2` The dismiss button has a translated label.
- `accessibility.4` The alert uses the title to estimate text direction, or the message when there is no title. It inherits the interface direction when the first directional word is right to left or when right-to-left words outnumber left-to-right words. Otherwise it uses left to right.
- `accessibility.5` The alert itself doesn't take focus. Its action does.
- `accessibility.6` Tab moves focus to the dismiss button or the alert's own action. Enter or Space selects the focused button.
- `accessibility.7` An alert that is already there when the page loads is not announced.
- `accessibility.8` Colour and icon don't reach someone who uses a screen reader, so the text must make the type clear on its own.
- `accessibility.9` The dismiss button is announced as "Dismiss alert".

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders an `ha-svg-icon` and an optional `ha-icon-button`.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- An error that someone needs to know about, with what to do about it.
- A warning about something that needs attention, or could go wrong.
- Useful context, like a tip or a change to be aware of.
- Confirming that something worked.

**Use something else**

- A decision someone must make before they can continue: a dialog (`src/components/ha-dialog.record.md`).
- A short label or status next to something else: a badge (`src/components/ha-badge.record.md`).
- Extra help that only shows on hover: a tooltip (`src/components/ha-tooltip.record.md`).

**Guidelines**

- Say what went wrong, and what to do about it. Don't only say that something went wrong.
- Use a title together with a message, never on its own.
- Use the narrow version in small spaces, like a card.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                       | By                |
| ------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------- |
| before record | Migrated from the contributors site | [Alert](https://contributors.home-assistant.io/design/components/alert/), contributors site commit `270b5a8` | contributors site |
