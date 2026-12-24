---
component: Schedule timeline
element: ha-schedule-timeline
code:
  - src/components/ha-schedule-timeline.ts
figma: "[open]"
related:
  - src/components/ha-dropdown.record.md
  - src/components/ha-tooltip.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Schedule timeline

## 1. Requirements

### Purpose

Shows a weekly schedule and lets people add, move, resize and remove its time blocks directly on the week.

### Scope

Editing a weekly, recurring schedule as time blocks on one 24-hour track per day.

### Out of scope

- Editing a block's exact times and additional data. The schedule form does that in its block editor.
- Choosing the days to copy a day to. The timeline asks for it with an event, and the schedule form shows the choice.

### Anatomy

- Axis: the hours above the tracks.
- Row: one per day, in the user's first-day-of-week order. It holds the day name, the track and the day menu.
- Track: the 24-hour bar of one day.
- Block: one time block on a track, with its times as label.
- Handles: the start and end edges of a block, to resize it.
- Preview: a dashed block for a block being created or edited outside the timeline.
- Day menu: copy the day or clear it.
- Times line: below a read-only timeline, the times of the selected block.

### Statements

**Function**

- `function.1` Shows every day of the week as a track from 00:00 to 24:00.
- `function.2` Tapping a free part of a track adds a block there. Dragging on a free part draws a block.
- `function.3` Dragging a block moves it. Dragging one of its edges resizes it.
- `function.4` The day menu copies the day to other days, or clears it.

**Variants**

- `variant.1` Editable: blocks can be added, moved, resized, deleted and selected, and every day has a day menu.
- `variant.2` Read-only: blocks can only be selected to show their times, and there is no day menu. Used for schedules set up in YAML.

**States**

- `state.1` Selected block: the block open in the editor, or the one whose times show below a read-only timeline.
- `state.2` Preview: a block being created or edited is drawn dashed on the days it would go to.
- `state.3` Conflict: a preview that overlaps an existing block is drawn as a conflict.
- `state.4` Replaced: while a block is edited and its preview has moved, the original block fades.

**Behaviour**

- `behaviour.1` Blocks snap to 15 minutes and never overlap. A block stops at its neighbours and at the ends of the day.
- `behaviour.2` A drawn block is at least 15 minutes long. A block already shorter is not lengthened by resizing.
- `behaviour.3` A press only turns into a drag after the pointer moved a few pixels, so a tap selects a block.
- `behaviour.4` On touch screens, short blocks get a larger tap area, and a tap selects the nearest block.
- `behaviour.5` Narrow blocks hide their times. Hovering or focusing a block shows its full label in a tooltip.
- `behaviour.6` Before a change from the timeline is applied, the parent can confirm it, for example to discard unsaved edits. If the week changed while confirming, the change is dropped.
- `behaviour.7` When a block with focus is deleted, focus moves to the last block of that day, or to its day menu.
- `behaviour.8` Escape cancels a drag, and letting go then changes nothing. The Escape does not reach the dialog around the timeline.
- `behaviour.9` Only one drag runs at a time. Another finger on a track is ignored until the drag ends.

**Content**

- `content.1` Times and day names follow the user's locale, including 12- or 24-hour time. Times with seconds show their seconds.

**Accessibility**

- `accessibility.1` Every block is a focusable button named with its day, its times and, when it has additional data, "with additional data".
- `accessibility.2` The tooltip uses the same text as the block's name, because the tooltip text becomes the name of its target.
- `accessibility.3` With the keyboard, Enter or Space selects a block, the arrow keys move it, Shift with the arrow keys changes its end time, and Delete or Backspace deletes it. A hidden hint describes these keys on every editable block.
- `accessibility.4` Arrow keys follow the reading direction in right-to-left languages.
- `accessibility.5` Shortcuts with Alt, Ctrl or Meta are left to the browser.
- `accessibility.6` Every track is a group named with its day. The axis and the previews are hidden from screen readers; the block editor describes the draft.

**Integration**

- `integration.1` Reports the new week with `value-changed`, a selected block with `schedule-block-selected` and a day to copy with `schedule-day-copy`. The parent keeps the week and the selection.
- `integration.2` Fills the height of its host. Given more height, the days spread out and the last one ends at the bottom.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

A `LitElement` that reads the locale from the internationalization context. Drag state lives in the component; the week, selection and preview come from the parent. Block positions are set through custom properties, so the stylesheet keeps logical properties. Container queries hide the times on narrow blocks and enlarge their tap areas on touch screens.

## 4. Usage

Used by the schedule helper form, when adding a schedule and in the schedule entity settings, together with its block editor and copy panel.

## 5. Decision log

| Date       | Decision                                                       | Reason                                                                                                                                                                                                                 | By     |
| ---------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 2026-11-16 | Weekly timeline with one track per day for the schedule editor | Worked on with UX in a [Discord thread](https://discord.com/channels/330944238910963714/1567893509015478424) and checked in [PR #55599](https://github.com/home-assistant/frontend/pull/55599#issuecomment-6916308903) | mbb365 |
