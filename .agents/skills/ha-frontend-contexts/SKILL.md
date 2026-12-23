---
name: ha-frontend-contexts
description: Home Assistant frontend Lit context and hass migration guidance. Use when adding or changing component state access, replacing hass reads, consuming entity or registry contexts, or reviewing rerender behavior.
---

# HA Frontend Contexts

Use this skill when a component reads Home Assistant state, registries, localization, services, config, UI data, connection state, or API helpers.

## Goal

Move leaf components away from the broad `hass: HomeAssistant` object. Broad `hass` access rerenders components for unrelated changes, hides the data a component depends on, and makes tests harder to mock.

Container components may keep `hass` when they own it and feed providers. Leaf components should consume the narrowest context that covers their reads.

## Core Files

- Context definitions: `src/data/context/index.ts`
- `consume` decorator, `ContextSubscriptionController`, and `consumeContext` / `ContextController` for reactive controllers: `src/common/decorators/consume.ts` (use instead of `@lit/context`'s `consume` and `ContextConsumer`, enforced by ESLint; call `dispose()` rather than `hostDisconnected()` + `removeController()` when permanently tearing down a dynamic `ContextSubscriptionController`)
- Entity-scoped consume helpers: `src/common/decorators/consume-context-entry.ts`
- Entity states hub: `src/state/entity-states-hub.ts` (provided via `entityStatesHubContext`, which custom cards read through `@home-assistant/frontend-sdk`; leaf components should read entity states through `consumeEntityState`, `consumeEntityStates` and `consumeStates`, not consume `entityStatesHubContext` directly, except for on-demand reads (see below). A component whose watched IDs depend on other states, such as `ha-map` following the zones its people are in, may take the hub with `ContextSubscriptionController` and call `hub.subscribeEntities`)
- Canonical migration example: `src/panels/lovelace/cards/hui-button-card.ts`
- Providers are wired by `contextMixin` on `HassBaseEl`; consumers do not wire providers manually.

## Context Selection

| Context                                                              | Replaces                                                                                                  |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `statesContext`                                                      | legacy `hass.states` compatibility record (prefer entity-scoped helpers)                                  |
| `entitiesContext`, `devicesContext`, `areasContext`, `floorsContext` | `hass.entities`, `hass.devices`, `hass.areas`, `hass.floors`                                              |
| `registriesContext`                                                  | all four registries together                                                                              |
| `servicesContext`                                                    | `hass.services`                                                                                           |
| `internationalizationContext`                                        | `hass.localize`, `hass.locale`, `hass.language`                                                           |
| `formattersContext`                                                  | entity and attribute formatters                                                                           |
| `configContext`                                                      | `hass.config`, `hass.user`, `hass.auth`, `hass.userData`                                                  |
| `connectionContext`                                                  | `hass.connection`, `hass.connected`, `hass.debugConnection`, `hass.hassUrl`                               |
| `apiContext`                                                         | `hass.callService`, `hass.callApi`, `hass.callApiRaw`, `hass.callWS`, `hass.sendWS`, `hass.fetchWithAuth` |
| `uiContext`                                                          | themes, selected theme, panels, sidebar, and UI state                                                     |
| `narrowViewportContext`                                              | narrow-layout boolean                                                                                     |
| `reducedMotionContext`                                               | `prefers-reduced-motion` media query                                                                      |
| `brandsAccessTokenContext`                                           | the `hass` rerender that brand images wait for to get their token                                         |

Lazy contexts subscribe on first consumer and tear down after the last consumer: `statesContext`, `labelsContext`, `fullEntitiesContext`, `mapEntitiesContext` (only zones, persons and device trackers, for map colors), `configEntriesContext`, `manifestsContext`, `triggerDescriptionsContext`, and `conditionDescriptionsContext`.

`hass` does not change when entity states change. `hass.states` is a getter that builds the record when read, so it suits one-shot reads (strategies, `getStubConfig`, actions) but never triggers a render. Copy `hass` with `withHassStates` (`src/state/legacy-hass-states.ts`) or property descriptors, never with a spread, which builds the record. Custom cards, badges, rows, features, panels, editors and legacy strategies still get a new `hass` on every state change: their host activates a `LegacyHassStatesController` while it holds a custom element, and passes it every `hass` through `apply()`.

The single-field contexts such as `localizeContext`, `themesContext`, and `userContext` are deprecated. Use grouped contexts instead.

Custom cards request contexts by key with a `context-request` event, as the custom card documentation on contributors.home-assistant.io describes, so the keys in `src/data/context/index.ts` and their values are a public API. Custom cards read the entity states hub (`entityStatesHubContext`) only through `@home-assistant/frontend-sdk` (`packages/frontend-sdk`), which falls back to `statesContext` on older frontends. `EntityStatesHub` implements the SDK's `EntityStatesHub` type, so changing the hub's public members fails the type check, and `test/data/context/sdk-contract.test.ts` checks that the SDK still reads both contexts. The SDK reads the entity registry from `entitiesContext`, and `EntityRegistryDisplayEntry` extends the SDK's type. Custom panels with `embed_iframe: true` run in their own document, which context requests cannot leave: `ha-panel-custom` passes the hub through `registerIframe`, and the iframe entrypoint (`src/entrypoints/custom-panel.ts`) provides it on its document element. That is the only context the panel gets there. Renaming or removing a key, changing its value, or dropping a deprecated context breaks them. A change to how card, badge, or feature hosts pass data, such as no longer setting `hass` or offering a new context, changes what custom cards should do too. For both, follow "Documentation Elsewhere" in `ha-frontend-review`.

## Consumption Patterns

Import `consume` from `src/common/decorators/consume`, not from `@lit/context`. The `@lit/context` version forces a host update on every context change, so every consumed field rerenders the component, even without `@state()`, and `transform` cannot skip anything. Our `consume` leaves update scheduling to the field:

- `@state()` plus `@consume`: rerenders when the context value changes.
- `@consume` with `transform`, with or without `@state()`: rerenders only when the transformed value changes.
- `@consume` alone: the field stays current but never triggers a render. Use this for values only read in event handlers or callbacks, such as `apiContext`, or for data read on demand, such as picker item callbacks.

In reactive controllers, extend `ContextController` and decorate fields with `consumeContext({ context, subscribe, transform })` from the same file. `transform` stores one part of the context value, and `contextUpdated()` runs only when that part changes. `@state()` does not work on controller fields; call `host.requestUpdate()` when the host needs to rerender. Example: `src/data/service-info-controller.ts`.

For lazily created subscriptions, use `ContextSubscriptionController` from the same file instead of `@lit/context`'s `ContextConsumer`, which also forces a host update. Its callback must store the value in a reactive field or call `host.requestUpdate()` itself when the host needs to rerender.

For websocket subscriptions in components that don't take `hass`, use `ConnectionSubscriptionController` from `src/data/connection-subscription-controller.ts`. It takes the connection from `connectionContext` and subscribes while the host is connected.

Use entity-scoped helpers when the component watches an entity ID held on the host:

```ts
@state() @consumeEntityState({ entityIdPath: ["_config", "entity"] })
private _stateObj?: HassEntityState | null;

@state() @consumeEntityRegistryEntry({ entityIdPath: ["_config", "entity"] })
private _entity?: EntityRegistryDisplayEntry;

@state() @consumeLocalize()
private _localize!: LocalizeFunc;
```

Like the frontend SDK, `consumeEntityState` sets `null` while the states have not loaded yet and `undefined` while the entity does not exist or there is no entity ID. The field type must accept `null`; for public fields the decorator fails the type check otherwise (private and protected fields cannot be checked). Test with `!stateObj` unless loading and missing need different output, never with `=== undefined`, and pass `stateObj ?? undefined` to helpers that only take `undefined`.

Use `consumeEntityStates` when the host property contains one or more entity IDs. It filters missing entities and preserves the previous record when none of the selected entities changed. It is `null` while the states of a non-empty ID list have not loaded yet, `{}` for an empty list and `undefined` while the path holds no ID or ID list.

```ts
@state() @consumeEntityStates({ entityIdPath: ["_config", "entities"] })
private _stateObjs?: Record<string, HassEntityState> | null;
```

Use `consumeStates` when the component needs every entity matching a predicate, such as all entities of one domain. A state change runs `filter` only for the changed entities. While `when` returns false the component does not subscribe at all, for example while a dialog is closed or for a tile without a zone badge. List the host properties that `filter` or `when` read in `watch`; a change to one of them rescans all entities, and like `entityIdPath`, a custom `shouldUpdate` must let it through.

```ts
@state() @consumeStates({
  filter: (entityId) => computeDomain(entityId) === "configurator",
  when: (host: MyDialog) => host._open,
  watch: ["_open"],
})
private _configurators: HassEntityStates = {};
```

Components that call `checkConditionsMet` themselves read states through `ConditionStateReadsController` (`src/common/condition/subscribe-state-reads.ts`). It updates the host only for the entities in its `ConditionStateReads`, plus every person and zone for a `location` condition, and passes `hub.states` to the condition checks. Shared helpers such as `checkConditionsMet`, `resolveEntityIDs` and `generateEntityFilter` take an `EntityStatesLookup`, so they accept the hub's live `Map` as well as a `hass.states` record. The map changes in place, so never memoize on its identity.

Visibility conditions need no controller of their own: they go through `ConditionEvaluatorController`, which subscribes to the hub only for the entities a client condition reads.

On-demand read exception: a leaf component that reads entity states on demand and never rerenders for them, such as the logbook components or `hui-map-card`, may consume the hub non-reactively with `@consume({ context: entityStatesHubContext, subscribe: true })` and no `@state()`. Say in a comment why it does not rerender, and let any rerender come from something narrower, such as `hui-map-card`'s `_trackedStates`. Components that render from entity states use the consume helpers above.

For a single field from a grouped context, pass `transform` to `@consume`. Its input type comes from the context:

```ts
@state()
@consume({ context: uiContext, subscribe: true, transform: ({ themes }) => themes })
private _themes!: Themes;
```

Add `watch` when `transform` depends on a host property, such as a computed entity ID, and type `this` with a `function`: `transform: function (this: MyCard, states) { ... }, watch: ["_entityId"]`. `consumeEntityState` and `consumeEntityStates` re-resolve `entityIdPath` in `hostUpdate` via `entityStatesHubContext`: any custom `shouldUpdate` must let changes to the first `entityIdPath` key through (otherwise Lit skips `hostUpdate` and the subscription stays bound to the previous entity ID), and `willUpdate` still sees the old state object on the update where the ID changes.

To consume a whole group untransformed, omit `transform` and type the field as `ContextType<typeof statesContext>` or the matching context type.

## Review Checklist

- The component consumes the narrowest context needed for the data it reads.
- A broad `hass` property is kept only when the component is a container or external API requires it.
- Entity-scoped reads use the consume helpers rather than ad hoc context transforms.
- A component that renders brand images consumes `brandsAccessTokenContext` with `@state()`, so the images fill in once the token arrives or rotates.
- Context fields read during render or `willUpdate` are marked `@state()` so updates trigger rendering. Fields only read outside the render cycle are left without `@state()`.
- Tests and mocks only provide the data the component actually consumes.
