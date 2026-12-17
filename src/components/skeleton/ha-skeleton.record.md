---
component: Skeleton
element: ha-skeleton
code:
  - src/components/skeleton/ha-skeleton.ts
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

# Skeleton

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on the Web Awesome skeleton, from the Home Assistant fork `@home-assistant/webawesome`.

### Out of scope

`[open]`

### Anatomy

`[review]`

1. **indicator**: the filled placeholder shape.
2. **wave**: the slanted sheen that sweeps across it.

### Statements

**Function** `[review]`

- `function.1` A placeholder shown while content loads. Its container sizes it.

**Variants** `[review]`

- `variant.1` Effect: `sheen` (default), and the other Web Awesome effects.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` All skeletons on the page share one slanted wave, from the top corner on the side text starts from to the opposite bottom corner.
- `behaviour.2` Each skeleton shows its own slice of the wave, so it flows from one into the next, and a skeleton added later joins mid-sweep.
- `behaviour.3` Each sweep starts as the last one leaves the content.
- `behaviour.4` The track is measured again when a skeleton comes, goes or changes size, and at the end of each sweep.
- `behaviour.5` Hidden skeletons don't count towards the track.
- `behaviour.6` Right to left, the wave is mirrored.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` With reduced motion, the wave and the pulse don't animate.
- `accessibility.2` In forced colours, the fill uses the system grey text colour.
- `accessibility.3` It has no role or label of its own.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

- Extends the Web Awesome skeleton, renders its own wave and places it with shared static code. It maps the colours and corner radius to Home Assistant tokens.
- Theme-facing custom properties are public API.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                                      | Reason                                                                              | By           |
| ------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------ |
| before record | The wave leans, and the track is longer by the content height times the slant | So it starts at the top corner of the content and clears the opposite bottom corner | code comment |
| before record | Browsers without `:dir()` don't mirror the wave                               | They don't know the selector, so the wave is placed left to right there             | code comment |
| before record | The track is the box around all visible skeletons                             | So no time goes on empty space around them                                          | code comment |
| before record | Every skeleton is read before any is written                                  | So layout runs once                                                                 | code comment |
| before record | The wave is placed in the indicator, not the host                             | The indicator can be smaller than the host, like a text skeleton's bar              | code comment |
| before record | All wave animations share the same start time                                 | So they stay in step                                                                | code comment |
| before record | The wave moves with transforms                                                | So it stays cheap                                                                   | code comment |
| before record | An update after the skeleton has gone doesn't add it back                     | It only rejoins when it is connected again                                          | code comment |
