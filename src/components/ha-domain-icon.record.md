---
component: Domain icon
element: ha-domain-icon
code:
  - src/components/ha-domain-icon.ts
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

# Domain icon

## 1. Requirements

### Purpose

`[open]`

### Scope

`[review]`

Built on `LitElement`, `ha-icon` and `ha-svg-icon`.

### Out of scope

`[open]`

### Anatomy

`[open]`

### Statements

**Function** `[review]`

- `function.1` Shows the icon of a domain, optionally for a device class and state.

**Variants** `[review]`

- `variant.1` Brand fallback: when there is no icon, shows the integration's brand icon instead of the default icon.

**States**

`[open]`

**Behaviour** `[review]`

- `behaviour.1` A given icon wins over the looked-up one.
- `behaviour.2` Without a connection it shows the fallback icon straight away.
- `behaviour.3` While the icon is loading, nothing is shown.
- `behaviour.4` Domains with a built-in fallback icon use it before the brand image.
- `behaviour.5` The brand image follows dark mode.

**Content**

`[open]`

**Accessibility** `[review]`

- `accessibility.1` The brand image has an empty alt text.

**Integration**

`[open]`

### Ruled out

`[open]`

## 2. Design

`[open]`

## 3. Implementation

`[review]`

A `LitElement` that looks up the icon with a task and renders `ha-icon`, `ha-svg-icon` or an image. No custom properties of its own.

## 4. Usage

`[open]`

## 5. Decision log

| Date          | Decision                                                    | Reason                                  | By           |
| ------------- | ----------------------------------------------------------- | --------------------------------------- | ------------ |
| before record | It subscribes to the brands access token without reading it | So it re-renders when the token changes | code comment |
