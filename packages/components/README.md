# @home-assistant/components

Home Assistant Components (`hac-*`): framework-agnostic web components built
with [Lit](https://lit.dev).

> [!WARNING]
> **The API isn't stable before version 1.0.0.** A new minor version, like
> `0.3.0`, can change any component: its attributes, properties, events,
> slots, CSS parts and CSS custom properties. These changes are listed under
> Breaking changes in the [changelog](CHANGELOG.md). Patch versions, like
> `0.2.1`, have no breaking changes.

## Installation

```bash
npm install @home-assistant/components
npm install lit
```

`lit` is a peer dependency. npm saves a range like `^0.2.0`, which before
1.0.0 only updates to patch versions: you move to a new minor version yourself,
after reading its breaking changes.

## Releases

The package is released with the Home Assistant frontend, when it has changes.
The npm tag says which Home Assistant release a version comes with. The version
number says how stable its API is.

- **`latest`:** versions like `0.2.0`, which come with a Home Assistant
  release. Fixes after the release come out as patch versions, like `0.2.1`.
- **`beta`:** versions like `0.3.0-beta.0`, which come with the Home Assistant
  beta, so you can try the next version before it's released. Fixes during the
  beta come out as the next beta, like `0.3.0-beta.1`. Between betas, `beta`
  stays on the last one, which can be older than `latest`. Install it with
  `npm install @home-assistant/components@beta`.

A new minor or major version always comes with a beta first. If it has none
yet when Home Assistant is released, that release publishes a beta of it, and
the version itself comes with the next release.

Each version has a
[GitHub release](https://github.com/home-assistant/frontend/releases) and a
section in the [changelog](CHANGELOG.md).
[Storybook](https://home-assistant-components.netlify.app) shows the version
under `latest`. Each of those versions also stays available at an address like
`v0-2-0--home-assistant-components.netlify.app`, and the newest beta at
`beta--home-assistant-components.netlify.app`.

## Registration

Every element is imported on its own, in one of two ways:

| Import                                        | Registers in         | For                                                         |
| --------------------------------------------- | -------------------- | ----------------------------------------------------------- |
| `@home-assistant/components/<element>`        | Global registry      | Home Assistant itself                                       |
| `@home-assistant/components/<element>/scoped` | Your scoped registry | Custom cards and other code that runs inside Home Assistant |

`<element>` is the tag name without the `hac-` prefix, like `card` for
`hac-card`. Variants of an element are nested under it, with `/` for the
`-`: `input/credential` for `hac-input-credential`.

Both use the copy bundled with your code. A scoped copy is isolated from the
one Home Assistant registers globally, so a custom card keeps the version it
was built with.

Global registration skips tag names that are already registered, so the first
registration wins and nothing throws.

### Global

```ts
import "@home-assistant/components/card";
```

### Scoped

Pass the component's elements to `ScopedElementsMixin` for Lit, or to
`createScopedElementRegistry` for plain custom elements. Forgetting the
elements is a TypeScript error, and a runtime error in plain JavaScript.

Lit:

```ts
import { LitElement, html } from "lit";
import { ScopedElementsMixin } from "@home-assistant/components/scoped";
import { hacCard } from "@home-assistant/components/card/scoped";

class MyCard extends ScopedElementsMixin(LitElement, [hacCard]) {
  render() {
    return html`<hac-card>…</hac-card>`;
  }
}
```

Plain custom elements:

```js
import {
  attachScopedShadow,
  createScopedElement,
  createScopedElementRegistry,
} from "@home-assistant/components/scoped";
import { hacCard } from "@home-assistant/components/card/scoped";

// Create the registry once, outside the class: all instances of the card share it
const registry = createScopedElementRegistry([hacCard]);

class MyCard extends HTMLElement {
  constructor() {
    super();
    const root = attachScopedShadow(this, { mode: "open" }, registry);
    root.innerHTML = "<hac-card>…</hac-card>";
    // or: root.append(createScopedElement(root, "hac-card"));
  }
}
```

`innerHTML`, `insertAdjacentHTML` and `createScopedElement` use the scoped
registry. `document.createElement` uses the global one, so avoid it for
scoped elements.

Scoped registries need native support (Chrome 146+, Safari 26, Firefox 159) or
`@webcomponents/scoped-custom-element-registry`, which Home Assistant loads.
Without either, elements are registered globally instead, and an already
registered tag name keeps its existing class.

Only elements rendered inside the shadow root use the scoped registry. Light
DOM content, such as slotted elements, uses the registry of the tree it is
written in.

### TypeScript

Each element's entry points declare its tag in `HTMLElementTagNameMap`, so
`document.querySelector("hac-card")` and templates are typed once the element
is imported. For the class itself, import its type from the `scoped` entry
point; `import type` loads nothing at runtime:

```ts
import type { HacCard } from "@home-assistant/components/card/scoped";
```

The package has no root entry point: each element and the scoped helpers
(`@home-assistant/components/scoped`) have their own.

### Custom elements manifest

`@home-assistant/components/custom-elements.json` describes every element's
attributes, properties, events, slots, parts and CSS custom properties, for
editors and documentation tools.

## Events

Events are named after the element that fires them, like
`hac-popover-show`, and bubble out of shadow roots. A listener further out
can therefore tell a popover closing from a dialog closing around it.

## Theming

Each component exposes its own `--hac-*` custom properties, documented in its
source, which take precedence. Next come the theme variables of the existing
Home Assistant element it replaces, so current themes keep working: `hac-card`
reads the variables of `ha-card` (`--ha-card-background`,
`--card-background-color`, `--ha-card-border-radius`, …). Last come the
semantic color tokens (`--ha-color-*`, like `--ha-color-surface-default`) and
their light values, so the components also render outside Home Assistant.

The legacy theme variables are a temporary bridge for this experiment, not the
target design. Home Assistant always defines some of them, like
`--card-background-color`, so inside Home Assistant they currently win over
the semantic tokens. Once themes move to the semantic tokens, the legacy
variables will be removed from the fallbacks.

## Structure

Each element has its own directory, named like its import path:

```
src/components/card/   <hac-card>  -> @home-assistant/components/card
  hac-card.ts          class and tag name, does not register itself
  global.ts            registers globally
  scoped.ts            element for a scoped registry  -> …/card/scoped
```

Variants of an element get a directory inside it:

```
src/components/input/credential/   <hac-input-credential>  -> @home-assistant/components/input/credential
```

Shared code lives in `src/utils/`: `registration/` for defining elements
(global and scoped), `element/` for helpers that components use
themselves, like slot checks, and `popup/` for the base of floating elements
like `hac-popover`, positioned with
[Floating UI](https://floating-ui.com), and `field/` for the base of form
fields.

Entry points are mapped with subpath patterns in `package.json`, so a new
element directory needs no `package.json` change. Only `global.ts` files have
side effects, which `sideEffects` relies on for tree shaking.

## Development

```bash
pnpm --filter @home-assistant/components build   # ESM, type declarations and custom-elements.json to dist/
pnpm --filter @home-assistant/components dev     # rebuild on change
pnpm --filter @home-assistant/components storybook   # Storybook on http://localhost:6006
```

Inside this repository the app uses the sources directly through
the `ha-source` export condition, so no build is needed during development.
The package is built with [Rslib](https://rslib.rs) in bundleless mode: every
source file becomes its own ES module. The build then generates a
[custom elements manifest](https://custom-elements-manifest.open-wc.org) from
the JSDoc of each element, so document new slots, parts, CSS properties and
events there.

### Storybook

Each element has stories in `stories/`. Their controls, API tables and event
logging come from the custom elements manifest, through
[`@wc-toolkit/storybook-helpers`](https://wc-toolkit.com/integrations/storybook/),
so a story only needs the template and the examples worth showing. The
toolbar switches between the light and dark Home Assistant theme and the text
direction. Restart Storybook after changing the JSDoc, as the manifest is
generated on start.

Pull requests from branches in this repository that change this package get
a Storybook preview, and the latest `dev` gets one too. Releases deploy
Storybook as [Releases](#releases) describes. To deploy by hand, run the
Components Storybook workflow on a branch or tag, with the main site or an
alias to deploy to.

### Changelog and versions

Add each change that people using the package will notice under
`## Unreleased` in [CHANGELOG.md](CHANGELOG.md), in the pull request that
makes it. A pull request that changes `src/` without adding anything there
fails a check, unless it has the `No changelog` label. Put breaking changes
under a `### Breaking changes` heading.

The changelog decides the releases. When the frontend version is bumped,
`script/version_bump.js` moves the changes under `## Unreleased` to the next
version and sets that version in `package.json`:

- a minor version for a new frontend release cycle, and a patch version for
  changes in the same cycle
- breaking changes never go in a patch version: they get a minor version before
  1.0.0, and a major version from then on
- the same version while it only has betas, so a fix during the beta goes into
  the next beta

With nothing under `## Unreleased`, the version stays and nothing is released.
The release workflow then publishes the version when the frontend is
released, as [Releases](#releases) describes.

Pull requests and pushes that change the package or the release scripts run
the release as a dry run: they bump the versions like the next release, then
build, pack and check the package for a frontend beta and a frontend release
without publishing. The summary of the Packages workflow run shows what each
would publish.
