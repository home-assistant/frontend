---
component: Text skeleton
element: ha-skeleton-text
code:
  - src/components/skeleton/ha-skeleton-text.ts
figma: "[open]"
related:
  - src/components/skeleton/ha-skeleton.record.md
lifecycle: built
status:
  requirements: stub
  design: stub
  implementation: stub
  usage: stub
editors: []
---

# Text skeleton

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Extends `ha-skeleton`. See its record. Only the differences from the parent are listed here.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` A placeholder for one line of text.

**Variants**

`[open]`

**States**

`[open]`

**Behaviour**

`[open]`

**Content** `[review]`

- `content.1` Takes the height of the surrounding line and draws a thinner bar in the middle of it, so swapping it for the text doesn't move anything.
- `content.2` Its width can be set to fit the expected text, and never goes past its container.

**Accessibility**

`[open]`

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends `HaSkeleton` and only adds styles.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                             | Reason                                                                                  | By           |
| ------------- | ------------------------------------ | --------------------------------------------------------------------------------------- | ------------ |
| before record | It is aligned to the top of the line | As tall as the line, any other alignment can make it stick out and make the line taller | code comment |
