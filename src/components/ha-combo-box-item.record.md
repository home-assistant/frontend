---
component: Combo box item
element: ha-combo-box-item
code:
  - src/components/ha-combo-box-item.ts
figma: "[open]"
related:
  - src/components/item/ha-row-item.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Combo box item

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-row-item`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **overline**: small text above the headline.
2. **headline**: the default slot or the `headline` slot.
3. **supporting text**: secondary lines.
4. **trailing text**: meta text between the content and the end slot.

### Statements

**Function** `[review]`

- `function.1` Lays out picker rows and picker fields. It has no interaction of its own.

**Variants** `[review]`

- `variant.1` Border top: a divider above the row.
- `variant.2` Multiline: text wraps instead of being cut off.

**States** `[review]`

- `state.1` A row with more than one line of text gets a taller minimum height.
- `state.2` Disabled: the content fades instead of switching to the disabled colour.
- `state.3` It doesn't render the parent's headline and supporting text wrappers or its `content` slot, so `wrap-headline` and `wrap-supporting-text` aren't supported here. Use `multiline` instead.

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Slotted app icons, images and state badges get a fixed size. Classes `code` and `domain` get their own text styles.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Used inside `ha-list-item-option` in picker lists and inside `ha-picker-field`, which give the interaction.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaRowItem` and replaces its inner template and spacing.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                     | Reason                                                                                                                                         | By           |
| ------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| before record | Disabled rows fade out                                                       | Instead of switching to the disabled colour                                                                                                    | code comment |
| before record | Multiline is off by default                                                  | To keep single-line rows                                                                                                                       | code comment |
| before record | The trailing text has no box of its own                                      | So its slotted content lays out as items of the row                                                                                            | code comment |
| 2026-12-16    | `wrap-headline` and `wrap-supporting-text` aren't supported, use `multiline` | It doesn't render the parent's headline and supporting text wrappers. `multiline` lets the headline and supporting text wrap. Agreed on Slack. | bramkragten  |
