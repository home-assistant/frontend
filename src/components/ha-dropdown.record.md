---
component: Dropdown
element: ha-dropdown
code:
  - src/components/ha-dropdown.ts
figma: "[open]"
related:
  - src/components/ha-dropdown-item.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Dropdown

## 1. Requirements

### Purpose

`[review]`

A dropdown puts actions that don't need to be visible all the time behind a button. It keeps the screen calm, while the actions stay one tap away. The most common case is the overflow menu: the three dots button on a page, a card or a row, with everything you can do with that item.

### Scope

`[review]`

Built on the Web Awesome dropdown, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[review]`

- The main action of a screen.
- Picking a value in a form. A dropdown is a menu, not a form field.

### Anatomy

`[review]`

1. **trigger**: the element that opens the menu, like an icon button or a button with a caret. It is the slotted button, or an anchor element set from code.
2. **menu**: the raised surface with the items.
3. **item**: one action or option, an `ha-dropdown-item`.

### Statements

**Function** `[review]`

- `function.1` Opens a menu of `ha-dropdown-item`s from a trigger.

**Variants** `[review]`

- `variant.1` The trigger is often an icon button with the three dots icon. A button with a caret also works, when a label makes the menu easier to find.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` The anchor can be set to another element than the slotted trigger.
- `behaviour.2` An `ha-icon-button` trigger is shown as selected while the menu is open.
- `behaviour.3` The menu flips instead of opening into the top or bottom safe area, and its height leaves room for it.
- `behaviour.4` Selecting the trigger opens the menu. Selecting it again closes it.
- `behaviour.5` Opening one dropdown closes any other open dropdown.
- `behaviour.6` By default, the menu opens below the trigger, aligned to its start. If there is no room, it flips to the other side.
- `behaviour.7` The menu shifts to stay clear of the edges of the screen.
- `behaviour.8` A long menu gets a maximum height and scrolls.
- `behaviour.9` Selecting an item closes the menu and moves focus back to the trigger. The page can keep the menu open from code.
- `behaviour.10` The menu also closes by selecting anywhere outside of it.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Enter or Space on the trigger opens or closes the menu. When it opens, focus moves to the first item.
- `accessibility.2` Arrow down and Arrow up move focus to the next or previous item. At the end, focus wraps around.
- `accessibility.3` Home and End move focus to the first or last item.
- `accessibility.4` Typing a letter moves focus to the first item whose label starts with the typed text.
- `accessibility.5` Escape closes the menu and moves focus back to the trigger. Tab closes the menu.
- `accessibility.6` Only one item at a time takes focus, so Tab doesn't walk through every item. Arrow keys move between items instead.
- `accessibility.7` The menu is announced as a menu.

**Integration** `[review]`

- `integration.1` Adds no variants or appearances of its own.
- `integration.2` The menu surface uses the card background, then the dialog surface, then the theme surface colour.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome dropdown and overrides how it finds its trigger and opens and closes the menu.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**When to use**

- Actions on an item that are used less often, like **Duplicate** or **Download**.
- View options, like which columns to show or the sort order.
- A short list of related items in a submenu, like the areas to move something to.

**Use something else**

- The main action of a screen: a button on the screen itself (`src/components/ha-button.record.md`). If people come to a screen to save, **Save** belongs there.
- Picking a value in a form: a select, or a select box (`src/components/ha-select-box.record.md`) for a few options that need explaining.
- Confirming a destructive action from the menu: a dialog (`src/components/ha-dialog.record.md`).

**Guidelines**

- Start the label of an action with a verb: **Edit**, **Duplicate**, **Download**.
- Put destructive actions, like **Delete**, at the end of the menu, with the danger variant.
- When a destructive action can't be undone, ask for confirmation in a dialog first.
- Use a submenu to keep a long list of related items out of the main menu.
- Disable an item when the action exists but isn't possible right now, instead of hiding it.

## 5. Decision log

| Date          | Decision                                          | Reason                                                                                                             | By                |
| ------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------- |
| before record | The menu flips away from the safe areas           | Opening into them would squeeze the menu with the height limit                                                     | code comment      |
| before record | The menu height is reduced by the safe-area inset | The auto size ignores safe areas, so a long menu could end up behind the Android navigation bar or the notch       | code comment      |
| before record | Migrated from the contributors site               | [Dropdown](https://contributors.home-assistant.io/design/components/dropdown/), contributors site commit `270b5a8` | contributors site |
| 2026-12-05    | JSDoc corrected to match the code                 | Mismatch fixed in the JSDoc: `integration.1` rewritten                                                             | matthiasdebaat    |
| 2026-12-08    | Invalid CSS fixed                                 | Stray comma removed from the fallback                                                                              | matthiasdebaat    |
