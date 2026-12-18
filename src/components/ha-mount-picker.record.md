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
- `state.3` For backup with no value, it shows the default backup mount as its own value, but doesn't pass it on with `value-changed`, on purpose. An empty value means the default mount to the Supervisor.

**Behaviour** `[review]`

- `behaviour.1` The default backup mount is listed first, the rest by name. The data disk option is first when it is the default, last otherwise.
- `behaviour.2` Fires `value-changed` and `change` after a timeout when the choice changes.

**Content** `[review]`

- `content.1` Each option shows an icon for its usage and a description of the mount.
- `content.2` The data disk option label falls back to hard-coded English when localisation isn't available. This is on purpose, see the decision log.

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

| Date       | Decision                                                        | Reason                                                                                                                                                                                                                                                                          | By          |
| ---------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 2026-12-16 | English fallback when a translation is missing, on purpose      | The build fills every language with English. A fallback only shows while translations load, in the gallery, and in custom cards or panels. Loading the English translations as well (option C) isn't worth it. Agreed on Slack.                                                 | bramkragten |
| 2026-12-16 | The default backup mount is shown but not passed on, on purpose | An empty value means the default mount to the Supervisor. Passing it on would mark actions as changed when they open, and keep them on the current mount if the default changes later. Agreed on Slack. [More](#the-default-backup-mount-is-shown-but-not-passed-on-on-purpose) | bramkragten |

### The default backup mount is shown but not passed on, on purpose

- **Why:** an empty value means the default mount to the Supervisor. Passing the default on would mark actions as changed when they open, and keep them on the current mount if the default changes later.
- **Considered:** passing the default on with `value-changed`.
- **Gave up:** while the value is empty, the picker's own value differs from its parent's.
- **Reopen when:** the picker can show the default without overwriting `value`.
