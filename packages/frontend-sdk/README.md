# @home-assistant/frontend-sdk

An easy, standard way to build stable custom cards, badges, features and panels
for Home Assistant.

> [!WARNING]
> **This package is in alpha. Its API can still change in any release, without
> notice or a major version bump.** Pin an exact version and read the
> [changelog](CHANGELOG.md) before you update.

## Installation

```bash
npm install --save-exact @home-assistant/frontend-sdk@alpha
```

`lit` is an optional peer dependency, needed only for
`@home-assistant/frontend-sdk/lit`. The package is published as ES2021, like
Lit 3.

## Why

The SDK gives you one standard way to build custom cards, badges, features and
panels that keep working across Home Assistant releases:

- **Easy:** the same few helpers work with Lit or with plain custom elements.
  They subscribe, unsubscribe and follow your config for you.
- **Standard:** every component reads Home Assistant's data the same way,
  through an API the frontend team maintains together with the frontend.
- **Stable:** when the frontend changes how it works inside, the SDK keeps
  working. It supports the Home Assistant versions of the last six months.
- **Fast:** your component updates only when the data it uses changes, not on
  every change anywhere in Home Assistant.

## Import structure

- **`@home-assistant/frontend-sdk/lit` (recommended):** for Lit elements, which
  the Home Assistant frontend is built with too. Decorators keep your element's
  fields up to date and update it when they change.
- **`@home-assistant/frontend-sdk`:** for plain custom elements and other
  frameworks. Subscriptions follow your element and call you back when the
  data changes. The types are exported from here too.

## Custom panels in an iframe

Custom panels with `embed_iframe: true` run in their own document. The SDK
finds entity states there from Home Assistant 2027.1. On older versions it
calls back with `null`. The entity registry is not available there yet.
