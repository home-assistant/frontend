# @home-assistant/components

Home Assistant Components (`hac-*`): framework-agnostic web components built
with [Lit](https://lit.dev).

> [!WARNING]
> **This package is in beta. The API of every component can still change in
> any release, without notice or a major version bump.** This covers
> attributes, properties, events, slots, CSS parts and CSS custom properties.
> Pin an exact version and read the [changelog](CHANGELOG.md) before you
> update.

## Installation

```bash
npm install --save-exact @home-assistant/components@beta
npm install lit
```

`lit` is a peer dependency.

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
a Storybook preview, and the latest `dev` gets one too.
