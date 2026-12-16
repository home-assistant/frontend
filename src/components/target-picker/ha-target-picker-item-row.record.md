---
component: Target picker item row
element: ha-target-picker-item-row
code:
  - src/components/target-picker/ha-target-picker-item-row.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Target picker item row

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. One row for a picked entity, device, area, floor or label in the target picker, and for the rows inside it in the target details.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **icon**: the item's icon, the integration logo for devices, or a state badge for entities with a picture.
2. **headline**: the item name.
3. **supporting text**: context, a not found or replaced message, what excludes it, or the entity state.
4. **summary**: the number of entities the item holds, as a button that opens the details.
5. **replace button**: for a device that was split into new devices.
6. **remove button**: an icon button at the end.
7. **checkbox**: in the target details, to exclude what the row holds.
8. **sub rows**: when expanded, rows for the devices and entities the item holds, indented by level.

### Statements

**Function** `[review]`

- `function.1` Shows a picked target item and what it resolves to.
- `function.2` Can show an exclusion: an item taken out of the target, with how many entities it removes.

**Variants** `[review]`

- `variant.1` Target row: clicking it fires a replace event, and it has a remove button.
- `variant.2` Expanded: lists the item's devices and entities below it.
- `variant.3` Sub entry: a row inside an expanded item. Entity sub entries open the more info dialog.
- `variant.4` Exclusion: muted, with a minus in front and a button to remove the exclusion.
- `variant.5` Selectable: a checkbox to exclude what the row holds. It can be checked, unchecked, indeterminate or locked.

**States** `[review]`

- `state.1` Not found: the row shows a localised not found message in an error style.
- `state.2` Replaced: a device that was split into new devices shows a swap icon, a replaced headline and a replace button. Without a remaining replacement it shows as not found.
- `state.3` Out: a row whose entities are all excluded has its name struck through.
- `state.4` Sub entries with no entities are not shown. An expanded item with no entities shows a no targets row.

**Behaviour** `[review]`

- `behaviour.1` Resolves which entities an item holds by asking the server, and only keeps the latest answer.
- `behaviour.2` The entity count can show how many pass the page's active filters, out of the total.
- `behaviour.3` External statistics picked as an entity are shown from their metadata, since they have no state.
- `behaviour.4` Clicking the summary asks the target picker to open the details.

**Content** `[review]`

- `content.1` All texts are localised.
- `content.2` A replaced device shows the primary replacement's name, or the first remaining one.

**Accessibility** `[review]`

- `accessibility.1` Exclusion rows start their name with a visually hidden localised "excluded" text.
- `accessibility.2` The remove and remove exclusion buttons have localised names, but they don't name the item.
- `accessibility.3` The checkbox's accessible name is the item name.
- `accessibility.4` Integration logos use the integration name as `alt`.

**Integration** `[review]`

- `integration.1` Opens the more info dialog from `src/dialogs/more-info/`.
- `integration.2` Gets states, registries, labels, localisation, formatters, the API, theme and config from context, not from `hass`.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders `ha-list-item-button` or `ha-list-item-base`, and itself again for sub rows.
- Expanded rows show the entity count in smaller, secondary text, also when `expand` is set as a property.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                       | Reason                                                                                                          | By             |
| ------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------- |
| before record | The replaced state only shows when a replacement is left       | If every replacement was deleted or filtered out, the row falls back to not found.                              | code comment   |
| before record | The target picker opens the details                            | It knows what is excluded from the whole target.                                                                | code comment   |
| before record | A replaced device is shown with the primary replacement's name | Instead of the removed device's ID. It falls back to the first remaining device if the primary one was deleted. | code comment   |
| 2026-12-15    | Style that never applied fixed                                 | `expand` is now reflected, so the expanded style applies however it is set                                      | matthiasdebaat |
