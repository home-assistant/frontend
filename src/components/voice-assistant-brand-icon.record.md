---
component: Voice assistant brand icon
element: voice-assistant-brand-icon
code:
  - src/components/voice-assistant-brand-icon.ts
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

# Voice assistant brand icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

A `LitElement` that shows the brand icon of a voice assistant.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function**

`[open]`

**Variants** `[review]`

- `variant.1` Uses the dark-optimised icon in dark mode.

**States**

`[open]`

**Behaviour**

`[open]`

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The image's alt text is the voice assistant's name.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that renders an `<img>` from the brands service. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                              | Reason                                    | By           |
| ------------- | ----------------------------------------------------- | ----------------------------------------- | ------------ |
| before record | The brands access token is watched without being read | So the icon renders again when it arrives | code comment |
