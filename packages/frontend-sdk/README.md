# @home-assistant/frontend-sdk

An easy, standard way to build stable custom cards, badges, features and panels
for Home Assistant.

> [!WARNING]
> **The API isn't stable before version 1.0.0.** The SDK is new, so expect
> breaking changes in new minor versions, like `0.3.0`. They are listed under
> Breaking changes in the [changelog](CHANGELOG.md). Patch versions, like
> `0.2.1`, have no breaking changes.

## Installation

```bash
npm install @home-assistant/frontend-sdk
```

npm saves a range like `^0.2.0`, which before 1.0.0 only updates to patch
versions: you move to a new minor version yourself, after reading its breaking
changes.

`lit` is an optional peer dependency, needed only for
`@home-assistant/frontend-sdk/lit`. The package is published as ES2021, like
Lit 3.

## Releases

The SDK is released with the Home Assistant frontend, when it has changes. The
npm tag says which Home Assistant release a version comes with. The version
number says how stable its API is.

- **`latest`:** versions like `0.2.0`, which come with a Home Assistant
  release. Fixes after the release come out as patch versions, like `0.2.1`.
- **`beta`:** versions like `0.3.0-beta.0`, which come with the Home Assistant
  beta, so you can try your cards against the beta before it's released. Fixes
  during the beta come out as the next beta, like `0.3.0-beta.1`. Between
  betas, `beta` stays on the last one, which can be older than `latest`.
  Install it with `npm install @home-assistant/frontend-sdk@beta`.

Each version has a
[GitHub release](https://github.com/home-assistant/frontend/releases) and a
section in the [changelog](CHANGELOG.md). Changes to the SDK add an entry
under `## Unreleased` in the changelog: those decide the next version. The
[components package](https://github.com/home-assistant/frontend/tree/dev/packages/components#changelog-and-versions)
describes how.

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
