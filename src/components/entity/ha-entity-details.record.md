---
component: Entity details
element: ha-entity-details
code:
  - src/components/entity/ha-entity-details.ts
figma: "[open]"
related:
  - src/components/list/ha-grouped-list.record.md
  - src/components/ha-attribute-value.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Entity details

## 1. Requirements

### Purpose

`[review]`

Shows everything Home Assistant holds for one entity, so More info and the States tool read the same data and show it the same way.

### Scope

`[review]`

The entity's ID, state, timestamps, device, area and attributes, as a list or as read-only YAML. The data comes from `computeEntityDetails` in `src/data/entity/entity_details.ts`.

### Out of scope

`[review]`

- Changing the entity. Set state lives in the States tool.
- The header, tabs and YAML switch around it. The screen that uses it owns those.

### Anatomy

`[review]`

1. **entity group**: a grouped list headed "Entity", with the entity ID, state, device, area, last changed and last updated.
2. **attributes group**: a grouped list headed "Attributes", one row per attribute, sorted by translated name.
3. **row**: a label on the start side and a value on the end side, with an optional copy button.
4. **raw line**: the stored text under the translated label or value.
5. **YAML view**: a read-only YAML editor with the same data.

### Statements

**Function** `[review]`

- `function.1` Shows one entity's details as a list, or as read-only YAML when YAML mode is on.
- `function.2` Copies a value to the clipboard, shows a tick on that row for 4 seconds and a toast.
- `function.3` A copy takes the translated value when only translated text shows, otherwise the stored value.

**Variants** `[review]`

- `variant.1` Display: translated (default), raw, or both.
- `variant.2` Layout: stacked (default) puts the groups under each other. Split puts them side by side when the component is at least 720 px wide.
- `variant.3` Copy values: every value gets its own copy button. Without it, only the entity ID row copies, when the row is pressed.
- `variant.4` Show registry: adds the device and area rows. A row without a device or area is left out.
- `variant.5` Show links: device and area link to their pages, the timestamps link to History from an hour before.

**States** `[review]`

- `state.1` Empty attributes: the attributes group says "None".
- `state.2` Copied: the copy icon on that row is a green tick.

**Behaviour** `[review]`

- `behaviour.1` The details follow the entity's state live.
- `behaviour.2` With display both, the raw line shows only when the stored text differs from the translated text.
- `behaviour.3` With display both, objects and lists of objects show once, as YAML, without a raw line.

**Content** `[review]`

- `content.1` Attribute values use `ha-attribute-value`, except supported features, which are spelled out by name.
- `content.2` Raw labels and values use the code font.

**Accessibility** `[review]`

- `accessibility.1` Each copy control is labelled "Copy {label}: {value}". Objects and lists of objects are labelled "Copy {label}" so a large value doesn't fill the label.
- `accessibility.2` The entity ID row without copy values is one button for the whole row.

**Integration** `[review]`

- `integration.1` Reads states, formatters, translations, config and registries from contexts, not `hass`.

- `[open]` Which parts each screen shows. Today More info shows translated text, no device or area rows, no links, and copies only the entity ID. The States tool shows both texts, the registry rows, links and a copy button on every value. Whether people choose this as a preference is not decided.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` that renders two `ha-grouped-list`s of `ha-list-item-base` and `ha-list-item-button` rows, or `ha-yaml-editor`.
- `computeEntityDetails` builds the rows, memoised on its inputs.
- The split layout uses a container query on the host.

## 4. Usage

`[review]`

- More info's Details view (`ha-more-info-details`), with display translated.

## 5. Decision log

| Date       | Decision                                                  | Reason                                                                                   | By            |
| ---------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------- |
| 2026-12-04 | More info and the States tool share one details component | So their details can't drift apart; each screen chooses which parts it shows             | States revamp |
| 2026-12-04 | Rows are rendered by the component, not a row element     | A wrapper element between the grouped list and its list items would break list semantics | States revamp |
