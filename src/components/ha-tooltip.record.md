---
component: Tooltip
element: ha-tooltip
code:
  - src/components/ha-tooltip.ts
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

# Tooltip

## 1. Requirements

### Purpose

`[review]`

A tooltip shows a short hint about an element when you hover over it or move keyboard focus to it. It is for extra information that is nice to have, but not needed to get the task done, like the name of an icon button or the full date behind a relative time like **5 minutes ago**.

### Scope

`[review]`

Built on the Web Awesome tooltip, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[review]`

- Anything essential, like instructions or an error. Tooltips only show on hover and keyboard focus, and on a touch screen they are hard or impossible to reach.
- Links, buttons or other interactive content. People can't reach them.

### Anatomy

`[review]`

1. **target**: the element the tooltip is about.
2. **body**: the surface with the tooltip text.

### Statements

**Function** `[review]`

- `function.1` Shows a short hint about its target while the target is hovered or has keyboard focus.

**Variants** `[review]`

- `variant.1` Placement: above the target by default. It can be placed on another side, like below or to the right.

**States** `[review]`

- `state.1` Disabled: the tooltip doesn't show.

**Behaviour** `[review]`

- `behaviour.1` Shows and hides after a delay. The delays differ from Web Awesome's defaults.
- `behaviour.2` No arrow and no animation by default.
- `behaviour.3` The tooltip flips to the other side, or shifts, when there is no room.
- `behaviour.4` Moving the pointer from the target onto the tooltip keeps it open.
- `behaviour.5` The tooltip shows when the target gets focus, and hides when it loses focus.
- `behaviour.6` A press anywhere outside the target hides an open tooltip.

**Content** `[review]`

- `content.1` Long text wraps at a narrow maximum width.
- `content.2` Text is aligned to the start. Wrapped lines are balanced to a similar length.
- `content.3` A tooltip with wrapped text is only as wide as its longest line. The width is fitted when the tooltip opens, not when its content changes while it is open.

**Accessibility** `[review]`

- `accessibility.1` Escape hides an open tooltip.
- `accessibility.2` The target needs to be focusable for keyboard users to see the tooltip. An icon is not focusable on its own.
- `accessibility.3` The tooltip text becomes the name of its target.
- `accessibility.4` On a target with a visible label, screen readers read the tooltip text instead of that label.

**Integration** `[review]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome tooltip and maps its variables to Home Assistant tokens for colours, font, padding, radius and shadow.
- Measures the lines of its text when it opens and narrows the body to the longest one (`content.3`). CSS alone leaves a body with wrapped text at its maximum width.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- Naming an icon without a visible label.
- Extra detail behind a short value, like the full date behind a relative time.

**Use something else**

- Anything essential, like instructions or an error: text on the screen itself, or an alert (`src/components/ha-alert.record.md`).

**Guidelines**

- Use a tooltip to name an icon without a label. Don't repeat a visible label: it adds nothing.
- Keep it to one short sentence, or a few words.
- Never put anything essential in a tooltip, like instructions or an error.
- No links, buttons or other interactive content.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                           | By                |
| ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------- |
| before record | Migrated from the contributors site | [Tooltip](https://contributors.home-assistant.io/design/components/tooltip/), contributors site commit `270b5a8` | contributors site |
| 2026-12-08    | Invalid CSS fixed                   | Fallback `0` changed to `0s`; `behaviour.2` already says there is no animation                                   | matthiasdebaat    |
