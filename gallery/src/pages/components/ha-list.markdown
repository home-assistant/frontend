---
title: List
---

# List

The list family provides accessible, keyboard-navigable list containers and
item variants. Pick the container based on semantics, then the item based on
interactivity.

## Containers

### `<ha-list-base>`

A styled container with roving-tabindex keyboard navigation. Host role is
`list`. Children should be `<ha-list-item-*>`. Arrow keys rove focus;
Home/End jump to the first/last enabled item; Enter/Space activates the
focused item.

With `virtual-focus`, DOM focus stays outside the list, for example in the
search field of a picker. The list then ignores key presses. The element that
owns the focus calls `moveActiveItem()`, and the list marks the row it points at
with the `active` attribute and scrolls it into view instead of focusing it.

**Attributes**

| Name            | Type    | Default | Description                                                      |
| --------------- | ------- | ------- | ---------------------------------------------------------------- |
| `wrap-focus`    | Boolean | `false` | Arrow keys wrap past the ends.                                   |
| `virtual-focus` | Boolean | `false` | Keep DOM focus outside the list and mark the active row instead. |
| `aria-label`    | String  | —       | Accessible name.                                                 |

**Events**

- `ha-list-activated` — Enter/Space on a focused item. Detail
  `{ index: number, item: HaListItemBase }`.

**Methods**

- `focus()` — focus the active item (or the first focusable one).
- `focusItemAtIndex(index)` — make the item at `index` active and focus it.
- `getActiveItemIndex()` — current active index, or `-1`.
- `setActiveItemIndex(index, focusItem?)` — move the active index without
  necessarily focusing.
- `moveActiveItem(target)` — move the active row to `"next"`, `"previous"`,
  `"first"`, `"last"`, `"next-page"` or `"previous-page"`, skipping rows that
  are not interactive or disabled. Meant for `virtual-focus`.
- `clearActiveItem()` — clear the active row.
- `updateListItems()` — re-discover slotted items (called automatically on
  slotchange).

**CSS parts**

- `base` — the outer `<div role="list">`.

**CSS custom properties**

- `--ha-list-gap` — spacing between items. Defaults to `0`.
- `--ha-list-padding` — padding around the list. Defaults to `0`.

### `<ha-list-selectable>`

Selectable list. Extends `ha-list-base`. Host role is `listbox`; items must be
`<ha-list-item-option>` (role `option`). Set `multi` for multi-select; the
host reflects `aria-multiselectable`.

**Attributes**

| Name    | Type    | Default | Description                            |
| ------- | ------- | ------- | -------------------------------------- |
| `multi` | Boolean | `false` | Allow multiple options to be selected. |

**Events**

- `ha-list-item-selected` — an option was selected. Detail is the option's
  index (`number`). In single mode this is the only selection event; in multi
  mode it fires for each option added to the selection.
- `ha-list-item-deselected` — an option was deselected (multi mode only). Detail
  is the option's index (`number`).

**Methods / getters**

- `selected` (getter) — current selection (`number` or `Set<number>`).
- `selectedItems` (getter) — selected `HaListItemOption` elements, in index
  order.
- `setSelected(indices)` — replace the entire selection.
- `select(index)` — add `index` to the selection (replaces in single mode).
- `toggle(index, force?)` — toggle a single index, or force on/off.
- `clearSelection()` — clear all.

### `<ha-list-nav>`

Same as `ha-list-base`, but wrapped in a `<nav>` landmark
(`<nav><div role="list">…</div></nav>`). Use `aria-label` to name the
landmark — the value is forwarded to the inner `<nav>`. Items should be
`<ha-list-item-button>` with an `href`.

**CSS parts**

- `nav` — the `<nav>` wrapper.
- `base` — the inner `<div role="list">`.

## Items

All items inherit from `ha-row-item`, which provides the row layout and the
shared slots/attributes below.

### Shared row layout (`ha-row-item`)

**Slots**

- `start` — leading container (icon/avatar).
- `end` — trailing container (meta/chevron).
- `headline` — primary text (overrides the `headline` attribute).
- `supporting-text` — secondary text (overrides the `supporting-text` attribute).
- `content` — escape hatch: replaces the entire middle column.

**Attributes**

| Name                   | Type    | Default | Description                                        |
| ---------------------- | ------- | ------- | -------------------------------------------------- |
| `headline`             | String  | —       | Primary text. Overridden by the slot.              |
| `supporting-text`      | String  | —       | Secondary text. Overridden by the slot.            |
| `wrap-headline`        | Boolean | `false` | Wrap the headline instead of truncating it.        |
| `wrap-supporting-text` | Boolean | `false` | Wrap the supporting text instead of truncating it. |
| `disabled`             | Boolean | `false` | Dims the row and blocks pointer events.            |

The headline and the supporting text stay on one line and are truncated with an
ellipsis by default. Set `wrap-headline` or `wrap-supporting-text` on rows whose
text has to stay readable in full, like settings with a description.

**CSS parts**

`base`, `start`, `content`, `headline`, `supporting-text`, `end`.

**CSS custom properties**

- `--ha-row-item-padding-block` — vertical padding.
- `--ha-row-item-padding-inline` — horizontal padding.
- `--ha-row-item-gap` — gap between `start`, `content`, and `end`.
- `--ha-row-item-min-height` — minimum row height (default `48px`).

### `<ha-list-item-base>`

Non-interactive list row. Host role is `listitem`. Inherits everything from
`ha-row-item`.

**Attributes**

- `interactive` (Boolean, default `false`) — opt this row into the parent
  list's roving tabindex. Useful for sortable rows that need keyboard focus
  but no click action. Interactive subclasses set this automatically.
- `active` (Boolean) — set by a parent list with `virtual-focus` on the row
  that keyboard navigation points at.

**CSS custom properties**

- `--ha-list-item-focus-radius` — focus outline border-radius.
- `--ha-list-item-focus-width` — focus outline width (steady state).
- `--ha-list-item-focus-width-start` — focus outline width at the start of
  the focus-in animation.
- `--ha-list-item-focus-offset` — focus outline offset.
- `--ha-list-item-focus-background` — background color on keyboard focus.
- `--ha-list-item-active-background` — background color of the `active` row.
  Defaults to `--ha-list-item-focus-background`.

### `<ha-list-item-button>`

Interactive row. Renders an inner `<a>` when `href` is set, otherwise a
`<button>`. The full row is the hit target. The inner element takes keyboard
focus, so screen readers announce it as a button or link with its state. Inside
a list using roving tabindex, the list's tab stop is on the inner element of
the active row, and that host has no `tabindex`. The other rows have
`tabindex="-1"` on the host, so they and the controls in their slots stay out of
the Tab order. The host delegates focus, so focusing it focuses the inner
element. Outside a list, the inner element has `tabindex="-1"`.

`aria-label`, `aria-current`, `aria-expanded` and `aria-keyshortcuts` set on
the host are also set on the inner element, so they are announced when it has
focus. For example, the reorder shortcuts of sortable rows. The elements that
`aria-describedby` on the host points to, like an `ha-tooltip` with
`association="description"`, also describe the inner element.

Only the headline and supporting text are inside the `<a>` or `<button>`; its
hit area is stretched over the whole row. The `start` and `end` slots sit next
to it, so controls placed there, like an `ha-icon-button` or `ha-dropdown`,
stay separate controls for screen readers. Slotted elements are raised above
the hit area so they can be clicked, except icons, badges, `span`s and empty
`div`s (dividers), which let clicks and hover through to the row. A focusable
element (with `tabindex`) is always raised. To keep another element clickable
on its own, like a drag handle, give it `z-index: 1` in the consumer's styles.
The `start` slot comes after the `<a>` or `<button>` in the DOM and is shown
before it, so Tab and focus reach the row before a control in that slot, like a
play button.

Subclasses customize the row by overriding `_renderStart()`,
`_renderContent()` and `_renderEnd()`. `_renderInner()` is not used.

**Attributes**

- `href` (String) — when set, renders an `<a>` instead of a `<button>`.
- `target` (String) — anchor `target` (requires `href`).
- `rel` (String) — anchor `rel` (requires `href`).
- `download` (String) — anchor `download` (requires `href`).

**CSS parts**

- `control` — the inner `<a>` or `<button>`.
- `ripple` — the ripple effect element.

### `<ha-list-item-switch>`

Row with a switch at the end, for settings that turn something on or off. The
whole row is the label of the switch: clicking anywhere on it toggles the
switch. For screen readers, the headline names the switch and the supporting
text describes it, so don't set `accessibleLabel` yourself.

The switch is its own tab stop, so the row doesn't join the roving tabindex of
a parent list. The row can also be used on its own, outside a list; it then has
no role.

Everything in the row is part of the label, so there is no `end` slot, and
the `start` slot is for icons and avatars only. For a row with other controls
next to the switch or inside its text, like an `ha-icon-button` or a link, use
`ha-list-item-base` with an `ha-switch` in the `end` slot and set its
`accessibleLabel`.

The row inherits the slots and attributes of `ha-list-item-base`, except
`interactive`, which it doesn't use.

```html
<ha-list-item-switch checked>
  <span slot="headline">Advanced mode</span>
  <span slot="supporting-text">Shows advanced settings and options.</span>
</ha-list-item-switch>
```

**Attributes**

- `checked` (Boolean, default `false`, reflected) — whether the switch is on.
- `haptic` (Boolean, default `false`) — vibrates on toggle. Only set it when
  the change is applied right away, not when the user still has to save.

**Events**

- `change` — the switch was toggled. Read the new state from `checked` on the
  row.

**CSS parts**

- `switch` — the `ha-switch`. It only shows the state; the row handles
  input.
- `base`, `start`, `content`, `headline`, `supporting-text` — as on
  `ha-row-item`. There is no `end` part.

### `<ha-list-item-option>`

Selectable row. Host role is `option`; reflects `aria-selected`. Designed to
sit inside `<ha-list-selectable>`, which owns selection state and toggles
`selected` on this item — the option itself does not fire selection events.

**Attributes**

- `selected` (Boolean, default `false`, reflected) — set by the parent
  `ha-list-selectable`.
- `indeterminate` (Boolean, default `false`, reflected) — draws the checkbox
  as mixed, for a row that stands for a partly selected set. Screen readers
  hear it as "Partly selected" through `aria-description`.
- `value` (String) — value identifying the option.
- `appearance` (`"line"` | `"checkbox"`, default `"line"`) — `"line"`
  highlights the row; `"checkbox"` renders a decorative `<ha-checkbox>`.
- `selection-position` (`"start"` | `"end"`, default `"start"`) — side the
  checkbox sits on when `appearance="checkbox"`.

**CSS parts**

- `checkbox` — wrapper around the `<ha-checkbox>` when `appearance="checkbox"`.
- `ripple` — the ripple effect element.

**CSS custom properties**

- `--ha-list-item-selected-background` — background color when selected
  (`appearance="line"`).
