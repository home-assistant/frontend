---
component: Tip
element: ha-tip
code:
  - src/components/ha-tip.ts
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

# Tip

## 1. Requirements

### Purpose

`[review]`

A tip is a single line of optional help that people can safely ignore, like a keyboard shortcut or a pointer to more help. It sits below the content it belongs to.

### Scope

`[review]`

A `LitElement` that shows a short tip with a light bulb icon.

### Out of scope

`[review]`

- Something people need to know to finish the task. That goes in the text, or in an alert.
- A warning or an error. That is an alert.
- A hint about one field. That is the helper text of the field.

### Anatomy

`[review]`

1. **icon**: a light bulb.
2. **prefix**: the word "Tip!", in a medium weight.
3. **text**: the default slot, with the hint in the secondary text colour. It can contain a link or a button.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` There is one tip. Only the content changes: plain text, or text with a link or a button in it.

**States** `[review]`

- `state.1` Renders nothing until localisation is available.

**Behaviour** `[review]`

- `behaviour.1` A tip does nothing by itself. A link or a button inside it works as usual.

**Content** `[review]`

- `content.1` The prefix is translated, from a key in the config panel strings.
- `content.2` The whole tip is centred.

**Accessibility** `[review]`

- `accessibility.1` A tip has no keyboard behaviour of its own. A link or a button inside it is in the tab order, like anywhere else.
- `accessibility.2` Screen readers read the prefix and the text as regular text.
- `accessibility.3` The icon is decorative.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with its own layout. No custom properties of its own.

## 4. Usage

`[review]`

**When to use**

- A shortcut that makes something faster, like a keyboard shortcut.
- A pointer to more help or more content, like the community or the blueprint exchange.

**Use something else**

- Something people need to know to finish the task, or a warning or an error: an alert (`src/components/ha-alert.record.md`).
- A short hint on hover or focus: a tooltip (`src/components/ha-tooltip.record.md`).

**Guidelines**

- Put the tip at the end of the content, where it doesn't get in the way, like below the cards on the **Settings** page, in the footer of the search dialog and below the list of blueprints.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                   | By                |
| ------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [Tip](https://contributors.home-assistant.io/design/components/tip/), contributors site commit `270b5a8` | contributors site |
