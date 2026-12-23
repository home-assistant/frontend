# Changelog

## Unreleased

- `subscribeEntityState` and `subscribeAllEntityStates` take an options
  object after `host`, like `subscribeEntityState(host, { entityId, callback })`,
  so every argument has a name and new options do not change the order.
- Filtered entity states: `subscribeFilteredEntityStates`,
  `FilteredEntityStatesSubscription` and the Lit decorator
  `consumeFilteredEntityStates` give a record of the entities a filter
  matches. The filter only runs again for the entities that changed, and the
  record stays the same object until a matching entity changes. The decorator
  takes `when`: while it returns `false` there is no subscription and the
  field keeps its last value. `watch` filters all entities again when host
  properties change.
- Entity registry: `subscribeEntityRegistryEntry`,
  `subscribeAllEntityRegistryEntries` and
  `subscribeFilteredEntityRegistryEntries`, the classes
  `EntityRegistryEntrySubscription`, `EntityRegistryEntriesSubscription` and
  `FilteredEntityRegistryEntriesSubscription`, and the Lit decorators
  `consumeEntityRegistryEntry`, `consumeEntityRegistryEntries`,
  `consumeAllEntityRegistryEntries` and `consumeFilteredEntityRegistryEntries`.
  They work like the ones for entity states. An entity without a unique ID has
  a state but no entry, so its entry is `undefined`.

## 0.1.0-alpha.0

First alpha release.

- Entity states: `subscribeEntityState` and `subscribeAllEntityStates`, with
  all entity states as a `ReadonlyMap` and what changed as
  `EntityStatesChange`.
- `EntityStateSubscription` and `EntityStatesSubscription` for elements
  without Lit: they subscribe while the element is connected and follow
  changes to the entity IDs.
- Like in Home Assistant, `null` means the states have not loaded yet and a
  single entity is `undefined` while it does not exist.
- Lit decorators in `@home-assistant/frontend-sdk/lit`:
  `consumeEntityState`, `consumeEntityStates` and `consumeAllEntityStates`.
  Like in Home Assistant, `@state()` decides whether the host updates, except
  for `consumeAllEntityStates`, which has `shouldUpdate` with what changed.
- Reads entity states from the entity states hub or the `states` context,
  whichever the running Home Assistant offers.
- An error in a callback does not stop other elements from getting the same
  update. It is thrown again on its own, so it still shows in the console.
- `EntityStatesHub`, the type of the entity states hub. The frontend
  implements it, so it only changes in a major version.
