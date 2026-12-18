# @home-assistant/frontend-sdk

Helpers for building Home Assistant custom cards, badges, features and panels.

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

Your card reads the data it needs from the frontend instead of from `hass`, and
updates only when that data changes, not on every change anywhere in Home
Assistant. The SDK keeps working when the frontend changes how it stores this
data.

It supports the Home Assistant versions of the last six months, currently
2026.6 and later, and uses the faster entity states hub on versions that have
it.

## Usage

```ts
import { html, LitElement } from "lit";
import { state } from "lit/decorators.js";
import type { HassEntityState } from "@home-assistant/frontend-sdk";
import { consumeEntityState } from "@home-assistant/frontend-sdk/lit";

class MyCard extends LitElement {
  @state() private _config?: { entity: string };

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState | null;

  public setConfig(config: { entity: string }) {
    this._config = config;
  }

  protected render() {
    return html`${this._stateObj?.state ?? "Unavailable"}`;
  }
}
```

Without Lit, a subscription follows your element and its config:

```ts
import { EntityStateSubscription } from "@home-assistant/frontend-sdk";

class MyCard extends HTMLElement {
  #entity = new EntityStateSubscription(this, (state) => {
    this.textContent = state?.state ?? "Unavailable";
  });

  public setConfig(config: { entity: string }) {
    this.#entity.setEntityId(config.entity);
  }

  public connectedCallback() {
    this.#entity.connect();
  }

  public disconnectedCallback() {
    this.#entity.disconnect();
  }
}
```

## API

| From         | Name                       | Gives you                                         |
| ------------ | -------------------------- | ------------------------------------------------- |
| package root | `EntityStateSubscription`  | One entity, following its ID while connected      |
| package root | `EntityStatesSubscription` | Several entities, following their IDs             |
| package root | `subscribeEntityState`     | One entity with a fixed ID, until you unsubscribe |
| package root | `subscribeAllEntityStates` | All entity states, when any entity changes        |
| `/lit`       | `consumeEntityState`       | The entity at `entityIdPath`, as a field          |
| `/lit`       | `consumeEntityStates`      | The entities at `entityIdPath`, as a field        |
| `/lit`       | `consumeAllEntityStates`   | All entity states, as a field                     |

When you only need a few entities, prefer the variants for one entity or a
record of entities over all entity states: they update your card far less
often.

A single entity is `null` while it does not exist, and `undefined` while Home
Assistant has not loaded the states yet, so you can tell "not found" from
"loading". The other variants are `undefined` while loading.
