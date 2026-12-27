---
component: Dropdown item
element: ha-dropdown-item
code:
  - src/components/ha-dropdown-item.ts
figma: "[open]"
related:
  - src/components/ha-dropdown.record.md
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: draft
editors: []
---

# Dropdown item

## 1. Requirements

### Purpose

`[review]`

One action or option in a dropdown menu.

### Scope

`[review]`

Built on the Web Awesome dropdown item, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **checkmark**: a checkbox icon, for checkbox items. Shows whether the option is on.
2. **icon**: optional, before the label.
3. **label**: the text.
4. **submenu**: optional nested menu.
5. **details**: optional extra content after the label, like a keyboard shortcut.
6. **submenu indicator**: on an item with a submenu, an arrow at the end.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Danger: the icon uses the danger colour.
- `variant.2` The variants come from the Web Awesome dropdown item. It adds no appearances.
- `variant.3` Danger: the label also turns red, like the icon.
- `variant.4` Checkbox items are for settings that are on or off, like which columns to show.
- `variant.5` A selected item marks the current choice from a set, like the sort order.

**States** `[review]`

- `state.1` Selected: medium weight, primary colour and a quiet primary fill.
- `state.2` Checked and indeterminate: for checkbox items, a checked or minus box icon.
- `state.3` Unchecked: a checkbox item shows an empty checkbox icon.
- `state.4` Hover: on devices that can hover, an item gets a neutral fill. A danger item gets a danger fill.
- `state.5` Focus: the focused item gets the same fill as on hover, and a focus ring.
- `state.6` Disabled: the item is faded, and selecting it does nothing.

**Behaviour** `[review]`

- `behaviour.1` Selecting a checkbox item toggles it before the menu closes.
- `behaviour.2` Moving the pointer from an item to its submenu keeps the submenu open, even when the pointer crosses other items on the way.

**Content** `[review]`

- `content.1` Long text wraps.

**Accessibility** `[review]`

- `accessibility.1` Checkbox items set `aria-checked` to mixed when indeterminate.
- `accessibility.2` Enter or Space on an item selects it, or opens its submenu.
- `accessibility.3` Arrow right opens the submenu of the focused item. Arrow left closes it and returns to its item. In a right to left language, the two arrows swap.
- `accessibility.4` Each item is announced with its position in the menu, like "2 of 5".
- `accessibility.5` Checkbox items are announced as checked or not checked, disabled items as disabled, and items with a submenu as having one.
- `accessibility.6` A selected item looks selected, but is not announced as selected.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome dropdown item. Replaces the checkbox icon and adds the selected and indeterminate states.
- Theme-facing custom properties are public API.

## 4. Usage

`[review]`

**Guidelines**

- Keep labels short. Start with a verb when the item runs an action: **Edit**, **Duplicate**, **Download**.
- An icon before the label helps people scan a longer menu.
- Use the danger variant for destructive actions, like **Delete**.
- Disable an item when the action exists but isn't possible right now.

## 5. Decision log

| Date          | Decision                            | Reason                                                                                                             | By                |
| ------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------- |
| before record | Long submenus scroll                | So they don't run off the screen, like the label list on a phone                                                   | code comment      |
| before record | Migrated from the contributors site | [Dropdown](https://contributors.home-assistant.io/design/components/dropdown/), contributors site commit `270b5a8` | contributors site |
| 2026-12-05    | JSDoc corrected to match the code   | Mismatch fixed in the JSDoc: `variant.2` rewritten                                                                 | matthiasdebaat    |
