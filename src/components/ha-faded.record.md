---
component: Faded
element: ha-faded
code:
  - src/components/ha-faded.ts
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

# Faded

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Cuts long content off at a set height and fades it out.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` Clicking the faded content shows all of it.
- `behaviour.2` Content only slightly taller than the faded height is shown in full.
- `behaviour.3` Rechecks the height when slotted content fires a content-resize event.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` Mismatch: the content can only be expanded with a click. It has no role, focus or keyboard handling.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` with a mask on a container. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                  | Reason                                                    | By           |
| ------------- | ----------------------------------------- | --------------------------------------------------------- | ------------ |
| before record | It listens for content-resize on the slot | `ha-markdown-element` fires it when rendering is complete | code comment |
