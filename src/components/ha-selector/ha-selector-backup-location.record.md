---
component: Backup location selector
element: ha-selector-backup_location
code:
  - src/components/ha-selector/ha-selector-backup-location.ts
figma: "[open]"
related:
  - src/components/ha-mount-picker.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Backup location selector

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Wraps `ha-mount-picker`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Asks the picker for backup mounts only. The selector options aren't used.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Loaded by `ha-selector` for the `backup_location` selector type.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders `ha-mount-picker` at full width. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
