---
component: Generic picker
element: ha-generic-picker
code:
  - src/components/ha-generic-picker.ts
figma: "[open]"
related: []
lifecycle: built
status:
  requirements: draft
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Generic picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement` with `PickerMixin`. A field that opens a searchable list in a popover, or in a bottom sheet on small screens. Other pickers are built on it.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **top label**: optional label above the field.
2. **field**: an `ha-picker-field`, or an add button when it has an add label and no value. Can be replaced through a slot. The button that shows the value and opens the list.
3. **skeleton**: an `ha-skeleton` over the field while items load.
4. **load error**: an `ha-alert` with a retry button in place of the field.
5. **popover**: a Web Awesome popover with an `ha-picker-combo-box`.
6. **bottom sheet**: an `ha-bottom-sheet` with the combo box, on small screens.
7. **helper text**: an `ha-input-helper-text` with the error and the helper.
8. **clear button**: removes the value, when the field is not required.
9. **arrow**: shows that the field opens a list.

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Field (default) or add button.
- `variant.2` Label in the field (default) or above it.
- `variant.3` The popover placement can be set. Default: below.

**States** `[review]`

- `state.1` Disabled: doesn't open.
- `state.2` Loading: a skeleton covers the field, the field is inert and the picker doesn't open. The skeleton fades out when loading ends.
- `state.3` Load error: an error with a retry button covers the field.
- `state.4` Invalid: the error message shows above the helper text.
- `state.5` Unknown value: a value that isn't in the list is flagged, unless custom values are allowed or the unknown state is turned off.
- `state.6` Opened: the field shows its opened style.
- `state.7` Disabled: the field is dimmed.
- `state.8` Hover and pressed: the field shows a ripple.
- `state.9` Focus: the line at the bottom of the field gets thicker, in the primary colour.

**Behaviour** `[review]`

- `behaviour.1` Clicking the field opens the list. On a small screen it opens a bottom sheet, otherwise a popover as wide as the field.
- `behaviour.2` Picking an item closes the list. The new value is sent after it has closed.
- `behaviour.3` Clearing the field sends an empty value.
- `behaviour.4` Focus moves to the combo box when the list has opened. In the iOS app, the app is asked to focus it.
- `behaviour.5` Filtering doesn't make the popover smaller than it opened.
- `behaviour.6` Escape is kept from reaching parent elements while the list is open.
- `behaviour.7` Typing filters the list as people type.

**Content** `[review]`

- `content.1` The loading label includes the picker's label when it has one, and is localised.

**Accessibility** `[review]`

- `accessibility.1` The popover and the bottom sheet have the dialog role, are modal and take the picker's label as name.
- `accessibility.2` The popover traps focus. The host delegates focus.
- `accessibility.3` While loading, the skeleton has the progressbar role and a localised name.
- `accessibility.4` Without a label, the dialog name falls back to the English text "Select option". This is on purpose, see the decision log.
- `accessibility.5` Tab moves focus to the field, and to the clear button when there is one. A disabled field is skipped.
- `accessibility.6` Enter or Space on the field opens the list.
- `accessibility.7` Arrow down and Arrow up move through the options. Home and End jump to the first or last option. Page up and Page down move a page through the list.
- `accessibility.8` Enter picks the highlighted option. While searching, the top match is highlighted. With only one option in the list, Enter picks it.
- `accessibility.9` Escape closes the list.
- `accessibility.10` Focus on the field has no separate focus ring.
- `accessibility.11` In the list, focus stays in the search field while the arrow keys move the highlight.
- `accessibility.12` The field fills the width it gets.
- `accessibility.13` The list is announced as a list of options, and the picked option as selected.
- `accessibility.14` The clear button is announced as "Clear", in the language of the user.
- `accessibility.15` The search field in the list is named after the picker: its aria-label, label or placeholder.
- `accessibility.16` The option list uses the same accessible name as the search field.
- `accessibility.17` Calling `focus()` focuses the default field, or the add button when shown. For a slotted field, it uses native focus delegation, which does not focus the slotted control.

**Integration** `[review]`

- `integration.1` Floor, label and icon pickers, among others, are built on it.
- `integration.2` Talks to the iOS companion app to focus the search field.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- A `LitElement` with `PickerMixin`. Uses the Web Awesome popover from `@home-assistant/webawesome`, `ha-bottom-sheet` and `ha-picker-combo-box`.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                                         | Reason                                                                                                                                                                                                                          | By                        |
| ------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| before record | The item getter must be memoised by the caller                                                   | To prevent lags                                                                                                                                                                                                                 | code comment              |
| before record | The skeleton stays rendered once loading starts and is hidden with CSS                           | So it can fade out over the field                                                                                                                                                                                               | code comment              |
| before record | The field keeps its place under the skeleton                                                     | So nothing moves and the two cross-fade when loading ends                                                                                                                                                                       | code comment              |
| before record | The new value is sent after the list has closed                                                  | To avoid flicker                                                                                                                                                                                                                | code comment              |
| before record | The combo box is rendered as the list opens, not once it is shown                                | The list sets the size of the popover                                                                                                                                                                                           | code comment              |
| before record | The popover keeps the height it opened with                                                      | Filtering must not shrink it                                                                                                                                                                                                    | code comment              |
| before record | The load error shares the field's grid cell                                                      | So a wrapping error grows the picker instead of covering what follows                                                                                                                                                           | code comment              |
| before record | The unknown state can be turned off                                                              | For a value that isn't in the list but that the value renderer shows on its own                                                                                                                                                 | code comment              |
| before record | The popover uses the radius of a dropdown menu                                                   | It is a menu surface, not a dialog                                                                                                                                                                                              | code comment              |
| 2026-12-05    | The field, list and keyboard statements that the area, device and entity pickers share live here | Design review of #56520: they come from the generic picker                                                                                                                                                                      | Matthias (matthiasdebaat) |
| 2026-12-16    | English fallback when a translation is missing, on purpose                                       | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack. | bramkragten               |
| 2026-12       | The search field is named after the picker                                                       | NVDA read no name after typing, and "Search" would repeat the placeholder                                                                                                                                                       | #55484                    |
