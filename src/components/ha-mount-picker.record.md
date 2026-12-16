---
component: Mount picker
element: ha-mount-picker
code:
  - src/components/ha-mount-picker.ts
figma: "[open]"
related:
  - src/components/ha-select.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Mount picker

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`. Wraps `ha-select` with the Supervisor's network storage mounts.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Lists CIFS, NFS and disk mounts, optionally only those for one usage: backup, media or share.
- `function.2` For backup, adds an option to use the data disk.

**Variants**

`[open]`

**States** `[review]`

- `state.1` Error: shows an `ha-alert` when the Supervisor isn't loaded or the mounts can't be fetched.
- `state.2` Renders nothing while the mounts load.
- `state.3` Mismatch: for backup with no value, it sets its own value to the default backup mount but fires no `value-changed`, so the parent doesn't get that value.

**Behaviour** `[review]`

- `behaviour.1` The default backup mount is listed first, the rest by name. The data disk option is first when it is the default, last otherwise.
- `behaviour.2` Fires `value-changed` and `change` after a timeout when the choice changes.

**Content** `[review]`

- `content.1` Each option shows an icon for its usage and a description of the mount.
- `content.2` Mismatch: the data disk option label falls back to hard-coded English when localisation isn't available.

**Accessibility**

`[open]`

**Integration** `[review]`

- `integration.1` Needs the `hassio` integration.

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that fetches the mounts on first render and renders `ha-select`.

## 4. Usage

`[open]`

## 5. Decision log

| Date | Decision | Reason | By  |
| ---- | -------- | ------ | --- |
