# @home-assistant/frontend-sdk

An easy, standard way to build stable custom cards, badges, features and panels
for Home Assistant.

> [!WARNING]
> **This package is in alpha. Its API can still change in any release, without
> notice or a major version bump.** Pin an exact version and read the
> [changelog](CHANGELOG.md) before you update.

## Installation

```bash
npm install --save-exact @home-assistant/frontend-sdk
```

`lit` is an optional peer dependency, needed only for
`@home-assistant/frontend-sdk/lit`. The package is published as ES2021, like
Lit 3.

## Releases

The SDK is released with the Home Assistant frontend, when it has changes:

- The Home Assistant beta gets a beta of the next version, like
  `0.2.0-beta.0`, under the npm tag `beta`. Fixes during the beta come out as
  the next beta.
- The stable Home Assistant release gets the stable version, like `0.2.0`,
  under `latest`. Later fixes come out as patch versions, like `0.2.1`.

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
