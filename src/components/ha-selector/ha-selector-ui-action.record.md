---
component: UI action selector
element: ha-selector-ui_action
code:
  - src/components/ha-selector/ha-selector-ui-action.ts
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

# UI action selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `hui-action-editor`. The editor lives in `src/panels/lovelace/components/`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States** `[review]`

- `state.1` Mismatch: the component has no disabled property and passes none, so the editor stays editable when the form is disabled.

**Behaviour** `[review]`

- `behaviour.1` The actions on offer and the default action come from the selector.
- `behaviour.2` The helper text is passed as the editor's tooltip text, which the editor shows in an info button next to the label above the field.
- `behaviour.3` For "Perform action" without an action picked, the editor shows an "Add action" button instead of the action fields.
- `behaviour.4` "Add action" opens the add action dialog with only the actions that perform a service. The card's entity, or else its area, is preselected under "By target" as a starting point only, when it still exists.
- `behaviour.5` Cancelling the add action dialog keeps the "Add action" button.
- `behaviour.6` The add action dialog offers to paste a copied automation action only when it performs a service without templates, because dashboards don't render templates.
- `behaviour.7` After an action is picked, the edit dialog opens. Changes in the edit dialog apply right away, without a save button.
- `behaviour.8` A picked action shows as a row with its icon, its description and target chips. Clicking the row opens the edit dialog. Clicking the chip of a target that exists opens the target details; a target that no longer exists shows as a warning chip without details.
- `behaviour.9` When the edit dialog closes, the focus returns to the row, also after adding, when the row replaced the "Add action" button, and after Replace. When Replace was opened from the row menu, the focus returns to the menu button. When the action was cleared in the edit dialog, the focus goes to the "Add action" button.
- `behaviour.10` A legacy `call-service` action is written as `perform-action`, with `perform_action` and `data` instead of `service` and `service_data`, on the first change.
- `behaviour.11` Replace, in the row menu and in the edit dialog menu, opens the add action dialog on the current action. Like Replace in the automation editor, the picked action keeps the part of the target it accepts and the data of fields with the same selector. The other options like the confirmation stay. A target picked with it replaces the old one. Picking the same action with another target keeps its data, also when emptied, apart from target IDs that older configs have in the data. The edit dialog then opens with the new action. Cancelling Replace returns to the card editor.
- `behaviour.12` `[open]` Run action, in the row menu and in the edit dialog.
- `behaviour.13` `[open]` Copy in the row menu.
- `behaviour.14` The edit dialog has a menu with "Edit in YAML", which `Ctrl+Shift+Y` also toggles, or `Cmd+Shift+Y` on macOS. Changes in YAML apply right away too.
- `behaviour.15` YAML that isn't a valid perform action isn't applied. The edit dialog then shows an error and stays in YAML until the YAML is valid again. Replace is disabled until then too.
- `behaviour.16` The row has a menu with Replace. It has no Edit, because clicking the row opens the edit dialog.

**Content**

`[open]`

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `ui_action` selector type.
- `integration.2` The older `ui-action` key maps to this selector.
- `integration.3` Depends on dashboard code in `src/panels/lovelace/`.
- `integration.4` The perform action flow is part of `hui-action-editor`, so it applies to every `ui_action` selector and every card editor that uses `hui-action-editor`, including custom cards.

### Ruled out

- A delete button or menu item on the perform action row. Switching the interaction's select to another action removes the perform action. [#57102](https://github.com/home-assistant/frontend/pull/57102)

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `hui-action-editor` from `src/panels/lovelace/components/` and fires its value again. No custom properties of its own.

For "Perform action", `hui-action-editor` renders `hui-perform-action-editor` from `src/panels/lovelace/editor/perform-action/`. It opens the add action dialog and `dialog-perform-action`.

## 4. Usage

`[open]`

## 5. Decision log

| Date       | Decision                                         | Reason                                                                                                                                                                      | By        |
| ---------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 2026-12-18 | No delete button on the perform action row       | Switching the select removes the interaction already. [#57102](https://github.com/home-assistant/frontend/pull/57102)                                                       | wendevlin |
| 2026-12-18 | Cancelling Replace may return to the card editor | Accepted while planning the follow-up. [#57102](https://github.com/home-assistant/frontend/pull/57102)                                                                      | wendevlin |
| 2026-12-21 | The row gets a menu with Replace, without Edit   | No row menu before there was something useful in it. Replace is the first. Edit would repeat the row click. [#57152](https://github.com/home-assistant/frontend/pull/57152) | wendevlin |
